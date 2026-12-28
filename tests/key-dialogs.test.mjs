/**
 * @packageDocumentation
 * The dialogs that add and rename a key.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOCALES,
  MATRIX,
  mountOn,
  rowOf,
  server,
  settle,
  t,
} from "./helpers/pages.mjs";

const { default: KeyAddModal } =
  await import("../frontend-vue/app/build/components/KeyAddModal.vue");
const { default: KeyRenameModal } =
  await import("../frontend-vue/app/build/components/KeyRenameModal.vue");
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
