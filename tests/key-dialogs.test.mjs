/**
 * @packageDocumentation
 * The dialogs that add and rename a key.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { serverRender, vue } from "./helpers/frontend-runtime.mjs";
import {
  LOCALES,
  MATRIX,
  mountOn,
  mountSetup,
  rowOf,
  server,
  settle,
  t,
} from "./helpers/pages.mjs";

const { default: FormRows } =
  await import("../frontend-vue/app/build/components/form/FormRows.vue");
const { default: KeyAddModal } =
  await import("../frontend-vue/app/build/components/KeyAddModal.vue");
const { default: KeyRenameModal } =
  await import("../frontend-vue/app/build/components/KeyRenameModal.vue");
const { default: LanguageAddModal } =
  await import("../frontend-vue/app/build/components/LanguageAddModal.vue");
const { default: WorkspaceCreateModal } =
  await import("../frontend-vue/app/build/components/WorkspaceCreateModal.vue");
const { default: WorkspaceRenameModal } =
  await import("../frontend-vue/app/build/components/WorkspaceRenameModal.vue");
const { useKeyActions } =
  await import("../frontend-vue/app/composables/translation/useKeyActions.ts");
const { default: MatrixNoRows } =
  await import("../frontend-vue/app/build/matrix/MatrixNoRows.vue");

const ADD_PROPS = {
  workspace: "shop",
  baseLocale: "en",
  locales: LOCALES,
  existingKeys: ["a.one", "a.two"],
  moduleRows: [],
};
const ADD = "dms_lang.key_add.submit";
const DIALOGS = [
  { name: "Add key", component: KeyAddModal, props: ADD_PROPS, submit: ADD },
  {
    name: "Rename key",
    component: KeyRenameModal,
    props: {
      workspace: "shop",
      path: "a.one",
      languageCount: 3,
      existingKeys: ["a.one", "a.two"],
      moduleKeys: [],
    },
    submit: "dms_lang.key_rename.submit",
  },
];

for (const { name, component, props, submit } of DIALOGS)
  void test(`${name} can be sent again after a failed request`, async () => {
    const ui = await mountOn(MATRIX, component, props);
    ui.propsOf("DmsInputText").at(-1)?.["onUpdate:modelValue"]?.("a.three");
    ui.propsOf("DmsInputTextarea").at(0)?.["onUpdate:modelValue"]?.("Three");
    await settle();
    server.failNext = true;
    ui.button(submit)?.onClick?.();
    await settle();
    assert.equal(Object.hasOwn(server.texts, "a.three"), false);
    assert.ok(
      ui.propsOf("UFormField").some((field) => field.error === "offline"),
    );
    assert.equal(ui.button(submit)?.disabled, false);
    ui.button(submit)?.onClick?.();
    await settle();
    assert.equal(Object.hasOwn(server.texts, "a.three"), true);
  });

void test("a rename on its way cannot be cancelled: the dialog closes on the new path", async () => {
  /** @type {(string | null)[]} */
  const closed = [];
  const ui = await mountOn(MATRIX, KeyRenameModal, {
    ...DIALOGS[1].props,
    /** @param {string | null} path */
    onClose: (path) => closed.push(path),
  });
  ui.propsOf("DmsInputText").at(-1)?.["onUpdate:modelValue"]?.("a.three");
  await settle();
  /** @type {PromiseWithResolvers<void>} */
  const { promise, resolve } = Promise.withResolvers();
  server.hold = promise;
  ui.button("dms_lang.key_rename.submit")?.onClick?.();
  await settle();
  assert.equal(ui.button("dms_lang.actions.cancel")?.disabled, true);
  const [modal] = ui.propsOf("UModal");
  assert.equal(modal.dismissible, false);
  assert.deepEqual(modal.close, { disabled: true });
  resolve();
  await settle();
  assert.equal(ui.propsOf("UModal")[0].dismissible, true);
  assert.deepEqual(closed, ["a.three"]);
});

const FIVE_LOCALES = [...LOCALES, "es", "it"];

void test("Add key keeps a refused text in sight when it shows fewer languages", async () => {
  const ui = await mountOn(MATRIX, KeyAddModal, {
    ...ADD_PROPS,
    locales: FIVE_LOCALES,
  });
  ui.propsOf("DmsInputText")[0]["onUpdate:modelValue"]?.("a.three");
  ui.propsOf("DmsInputTextarea")[0]["onUpdate:modelValue"]?.("Three");
  ui.button(t("dms_lang.key_add.more_languages", 2))?.onClick?.();
  await settle();
  ui.propsOf("DmsInputTextarea")[3]["onUpdate:modelValue"]?.("a@b");
  await settle();
  ui.button("dms_lang.key_add.fewer_languages")?.onClick?.();
  await settle();
  assert.equal(ui.button(ADD)?.disabled, true);
  assert.equal(ui.propsOf("DmsInputTextarea").length, 4);
  assert.equal(
    ui.propsOf("UFormField").filter((field) => field.error).length,
    1,
  );
});

void test("Add key does not refuse a module's own text, which it does not send", async () => {
  const ui = await mountOn(MATRIX, KeyAddModal, {
    ...ADD_PROPS,
    locales: FIVE_LOCALES,
    moduleRows: [{ key: "dms.mail", values: { en: "Mail", it: "a@b" } }],
  });
  ui.propsOf("DmsInputText")[0]["onUpdate:modelValue"]?.("dms.mail");
  ui.propsOf("DmsInputTextarea")[0]["onUpdate:modelValue"]?.("E-mail");
  await settle();
  assert.equal(ui.button("dms_lang.key_add.submit_override")?.disabled, false);
});

void test("Add another counts the keys just added in the namespace of the next one", async () => {
  const ui = await mountOn(MATRIX, KeyAddModal, ADD_PROPS);
  /** @param {string} path */
  const typePath = async (path) => {
    ui.propsOf("DmsInputText")[0]["onUpdate:modelValue"]?.(path);
    await settle();
  };
  ui.propsOf("DmsInputCheckbox")[0]["onUpdate:modelValue"]?.(true);
  await typePath("shop.a");
  ui.propsOf("DmsInputTextarea")[0]["onUpdate:modelValue"]?.("A");
  await settle();
  ui.button(ADD)?.onClick?.();
  await settle();
  await typePath("shop.b");
  assert.equal(
    ui.propsOf("UFormField")[0].help,
    t("dms_lang.key_add.path_namespace", { namespace: "shop", count: 1 }),
  );
});

void test("Add key names the search and starts from it", async () => {
  /** @type {(string | undefined)[]} */
  const asked = [];
  const empty = await mountOn(MATRIX, MatrixNoRows, {
    flat: { rows: [rowOf("a.one")] },
    filters: { filter: "all", missingIn: "", namespace: "", search: "shop.a" },
    canManageKeys: true,
    formatCount: String,
    resetFilters() {},
    /** @param {string} [initialPath] */
    addKey: (initialPath) => asked.push(initialPath),
  });
  empty.propsOf("DmsEmptyState")[0].actions?.at(-1)?.onClick();
  assert.deepEqual(asked, ["shop.a"]);
  const dialog = await mountOn(MATRIX, KeyAddModal, {
    ...ADD_PROPS,
    initialPath: "shop.a",
  });
  assert.equal(dialog.propsOf("DmsInputText")[0].modelValue, "shop.a");
});

const PROJECT_FILES = "/modules/lang/translations?workspace=default";

/**
 * Runs `press` twice in a row on the project files, then once more after the
 * dialog closed, and answers how many dialogs were open each time.
 *
 * @param {(actions: ReturnType<typeof useKeyActions>) => unknown} press
 */
async function dialogsOpenedBy(press) {
  /** @type {((value: null) => void)[]} */
  const open = [];
  Object.assign(globalThis, {
    useOverlay: () => ({
      create: () => ({ open: () => new Promise((close) => open.push(close)) }),
    }),
  });
  server.workspaces = { default: { kind: "default", editable: true } };
  const actions = await mountSetup(PROJECT_FILES, useKeyActions);
  press(actions);
  press(actions);
  await settle();
  const twice = open.length;
  for (const close of open.splice(0)) close(null);
  await settle();
  press(actions);
  await settle();
  return [twice, open.length];
}

void test("a double press on Add key opens one dialog, and a later press another", async () => {
  assert.deepEqual(
    await dialogsOpenedBy(({ addKey }) => addKey("shop.a")),
    [1, 1],
  );
});

void test("a double press on Rename opens one dialog, and a later press another", async () => {
  assert.deepEqual(
    await dialogsOpenedBy(({ renameKey }) => renameKey("a.one")),
    [1, 1],
  );
});

const DmsFormRequiredLegendStub = vue.defineComponent({
  setup: () => () =>
    vue.h("p", { class: "text-dimmed text-xs" }, [
      vue.h("span", { class: "text-error", "aria-hidden": "true" }, "*"),
      " dms.form.required_legend",
    ]),
});

void test("FormRows renders the required legend only when hasRequired is set", async () => {
  /** @param {boolean} hasRequired */
  const renderRows = async (hasRequired) =>
    (
      await serverRender(() => {
        const { appContext } = vue.getCurrentInstance();
        appContext.config.globalProperties.$t = t;
        appContext.app.component(
          "DmsFormRequiredLegend",
          DmsFormRequiredLegendStub,
        );
        return () =>
          vue.h(
            FormRows,
            { hasRequired },
            { default: () => vue.h("div", "fields") },
          );
      })
    ).html;
  const withLegend = await renderRows(true);
  const withoutLegend = await renderRows(false);
  assert.match(withLegend, /fields/);
  assert.match(withLegend, /\*/);
  assert.match(withLegend, /dms\.form\.required_legend/);
  assert.match(withLegend, /pb-2/);
  assert.match(withoutLegend, /fields/);
  assert.doesNotMatch(withoutLegend, /dms\.form\.required_legend/);
});

const OVERLAY_DIALOGS = [
  {
    name: "KeyAddModal",
    component: KeyAddModal,
    props: ADD_PROPS,
    cancelValue: [],
  },
  {
    name: "KeyRenameModal",
    component: KeyRenameModal,
    props: DIALOGS[1].props,
    cancelValue: null,
  },
  {
    name: "LanguageAddModal",
    component: LanguageAddModal,
    props: { workspace: "shop", existing: LOCALES, baseName: "English" },
    cancelValue: false,
  },
  {
    name: "WorkspaceCreateModal",
    component: WorkspaceCreateModal,
    props: {},
    cancelValue: null,
  },
  {
    name: "WorkspaceRenameModal",
    component: WorkspaceRenameModal,
    props: { workspace: "shop" },
    cancelValue: null,
  },
];

for (const { name, component, props, cancelValue } of OVERLAY_DIALOGS)
  void test(`${name} closes its overlay on cancel and on UModal dismiss`, async () => {
    for (const action of ["cancel", "dismiss"]) {
      /** @type {unknown[]} */
      const closed = [];
      const open = vue.ref(true);
      const host = vue.defineComponent(
        () => () =>
          vue.h(component, {
            ...props,
            open: open.value,
            "onUpdate:open": (/** @type {boolean} */ value) => {
              open.value = value;
            },
            onClose: (/** @type {unknown} */ value) => {
              open.value = false;
              closed.push(value);
            },
          }),
      );
      const ui = await mountOn(MATRIX, host);
      assert.equal(ui.propsOf("UModal")[0].open, true);
      if (action === "cancel")
        ui.button("dms_lang.actions.cancel")?.onClick?.();
      else {
        const listener = ui.propsOf("UModal")[0]["onUpdate:open"];
        for (const fn of Array.isArray(listener) ? listener : [listener])
          fn?.(false);
      }
      await settle();
      assert.deepEqual(closed, [cancelValue]);
      assert.equal(ui.propsOf("UModal")[0].open, false);
    }
  });

const CONFLICT_KEYS = ["a.one", "a.two", "b.c.d"];
const MODULE_KEYS = ["dms.mail", "mod.sub.leaf"];

void test("KeyAddModal reports key and module path conflicts", async () => {
  const addUi = await mountOn(MATRIX, KeyAddModal, {
    ...ADD_PROPS,
    existingKeys: CONFLICT_KEYS,
    moduleRows: MODULE_KEYS.map((key) => ({ key, values: { en: key } })),
  });
  /** @param {string} value */
  const setAddPath = async (value) => {
    addUi.propsOf("DmsInputText")[0]["onUpdate:modelValue"]?.(value);
    await settle();
    return addUi.propsOf("UFormField")[0];
  };
  assert.equal(
    (await setAddPath("a.one")).error,
    t("dms_lang.key_add.path_taken", {
      path: "a.one",
      parent: "a.one",
      example: "a.one",
      count: 1,
    }),
  );
  assert.equal(
    (await setAddPath("a")).error,
    t("dms_lang.key_add.path_namespace_conflict", {
      path: "a",
      parent: "a.one",
      example: "a.one",
      count: 2,
    }),
  );
  assert.equal(
    (await setAddPath("a.one.sub")).error,
    t("dms_lang.key_add.path_parent_conflict", {
      path: "a.one.sub",
      parent: "a.one",
      example: "a.one",
      count: 1,
    }),
  );
  const overrideField = await setAddPath("dms.mail");
  assert.equal(overrideField.error, undefined);
  assert.equal(
    overrideField.help,
    t("dms_lang.key_add.module_override", { path: "dms.mail" }),
  );
  assert.equal(
    (await setAddPath("mod.sub")).error,
    t("dms_lang.key_add.module_namespace", {
      path: "mod.sub",
      parent: "mod.sub.leaf",
      example: "mod.sub.leaf",
      count: 1,
    }),
  );
  assert.equal(
    (await setAddPath("dms.mail.sub")).error,
    t("dms_lang.key_add.module_parent", {
      path: "dms.mail.sub",
      parent: "dms.mail",
      example: "dms.mail",
      count: 1,
    }),
  );
});

void test("KeyRenameModal reports key and module path conflicts", async () => {
  const renameUi = await mountOn(MATRIX, KeyRenameModal, {
    ...DIALOGS[1].props,
    existingKeys: CONFLICT_KEYS,
    moduleKeys: MODULE_KEYS,
  });
  /** @param {string} value */
  const setRenamePath = async (value) => {
    renameUi.propsOf("DmsInputText").at(-1)?.["onUpdate:modelValue"]?.(value);
    await settle();
    return renameUi.propsOf("UFormField").at(-1);
  };
  assert.equal(
    (await setRenamePath("a.two"))?.error,
    t("dms_lang.key_add.path_taken", {
      path: "a.two",
      parent: "a.two",
      example: "a.two",
      count: 1,
    }),
  );
  assert.equal(
    (await setRenamePath("b"))?.error,
    t("dms_lang.key_add.path_namespace_conflict", {
      path: "b",
      parent: "b.c.d",
      example: "b.c.d",
      count: 1,
    }),
  );
  assert.equal(
    (await setRenamePath("a.two.sub"))?.error,
    t("dms_lang.key_add.path_parent_conflict", {
      path: "a.two.sub",
      parent: "a.two",
      example: "a.two",
      count: 1,
    }),
  );
  assert.equal(
    (await setRenamePath("dms.mail"))?.error,
    t("dms_lang.key_rename.module_key", {
      path: "dms.mail",
      parent: "dms.mail",
      example: "dms.mail",
      count: 1,
    }),
  );
  assert.equal(
    (await setRenamePath("mod.sub"))?.error,
    t("dms_lang.key_add.module_namespace", {
      path: "mod.sub",
      parent: "mod.sub.leaf",
      example: "mod.sub.leaf",
      count: 1,
    }),
  );
  assert.equal(
    (await setRenamePath("dms.mail.sub"))?.error,
    t("dms_lang.key_add.module_parent", {
      path: "dms.mail.sub",
      parent: "dms.mail",
      example: "dms.mail",
      count: 1,
    }),
  );
});
