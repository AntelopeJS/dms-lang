/**
 * @packageDocumentation
 * The language fields of the key panel: what leaving one saves, drops or shows.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { vue } from "./helpers/frontend-runtime.mjs";
import { MATRIX, mountOn, server, settle } from "./helpers/pages.mjs";

const { default: KeyEditorDrawer } =
  await import("../frontend-vue/app/build/components/KeyEditorDrawer.vue");
const { useSaveStates } =
  await import("../frontend-vue/app/build/composables/useKeySaves.ts");

/**
 * The key panel on one key, and its French field.
 *
 * @param {string} key
 */
async function openPanel(key) {
  const ui = await mountOn(MATRIX, KeyEditorDrawer, {
    keys: [key],
    workspace: "shop",
    startIndex: 0,
    editable: true,
    manageKeys: true,
  });
  const field = () =>
    ui.propsOf("UTextarea").find((props) => props.id?.endsWith("-fr"));
  return {
    field,
    /** @param {string} text */
    type: async (text) => {
      field()?.["onUpdate:modelValue"]?.(text);
      await settle();
    },
    leave: async () => {
      field()?.onBlur?.();
      await settle();
    },
    /** @param {string} label */
    click: async (label) => {
      ui.button(label)?.onClick?.();
      await settle();
    },
    /**
     * Clicks a button while the field has the focus, as a browser does: the
     * press blurs the field unless the button prevents it, and the click only
     * reaches a button still on the page.
     *
     * @param {string} label
     */
    clickFromField: async (label) => {
      let isPrevented = false;
      ui.button(label)?.onMousedown?.({
        preventDefault: () => (isPrevented = true),
      });
      if (!isPrevented) field()?.onBlur?.();
      await settle();
      ui.button(label)?.onClick?.();
      await settle();
    },
  };
}

void test("Discard drops a text that failed to save while its field has the focus", async () => {
  const panel = await openPanel("a.one");
  await panel.type("Unwanted");
  server.failNext = true;
  await panel.click("dms_lang.drawer.save");
  await panel.clickFromField("dms_lang.drawer.discard");
  assert.equal(server.texts["a.one"].fr, undefined);
  assert.equal(panel.field()?.["model-value"], "");
});

/** A key of an installed module, without a text of the project. */
function installModuleKey() {
  server.texts = { "dms.save": {} };
  server.inherited = { "dms.save": { en: "Save", fr: "Enregistrer" } };
}

void test("a module's text emptied and left shows again: nothing replaces it", async () => {
  installModuleKey();
  const panel = await openPanel("dms.save");
  await panel.type("");
  await panel.leave();
  assert.equal(panel.field()?.["model-value"], "Enregistrer");
  assert.deepEqual(server.texts["dms.save"], {});
});

void test("a text emptied while it was being saved stays empty", async () => {
  installModuleKey();
  const panel = await openPanel("dms.save");
  /** @type {PromiseWithResolvers<void>} */
  const { promise, resolve } = Promise.withResolvers();
  server.hold = promise;
  await panel.type("Sauver");
  await panel.leave();
  await panel.type("");
  await panel.leave();
  resolve();
  await settle();
  assert.equal(panel.field()?.["model-value"], "");
});

void test("a second save shows Saved for its whole time", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { flashSaved, stateOf } = useSaveStates(vue.ref({}));
  flashSaved("fr");
  context.mock.timers.tick(1500);
  flashSaved("fr");
  context.mock.timers.tick(1500);
  assert.equal(stateOf("fr"), "saved");
  context.mock.timers.tick(300);
  assert.equal(stateOf("fr"), "idle");
});
