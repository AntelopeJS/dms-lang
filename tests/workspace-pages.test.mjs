/**
 * @packageDocumentation
 * The overview and the settings of a workspace.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { goTo, mountOn, server, settle } from "./helpers/pages.mjs";

const { default: WorkspaceGeneral } =
  await import("../frontend-vue/app/components/WorkspaceGeneral.vue");

/** The settings of the workspace `shop`, which another one sits next to. */
async function openSettings() {
  server.workspaces = {
    shop: { kind: "added", editable: true, description: "Shop texts" },
    docs: { kind: "added", editable: true, description: "Docs texts" },
  };
  const ui = await mountOn(
    "/modules/lang/workspace?workspace=shop",
    WorkspaceGeneral,
  );
  const field = () => ui.propsOf("DmsInputTextarea")[0];
  return {
    field,
    state: () => ui.propsOf("DmsSaveStatus")[0].state,
    /**
     * Goes into the field, types `text` when there is one, and leaves it.
     *
     * @param {string} [text]
     */
    visit: async (text) => {
      field().onFocus?.();
      if (text !== undefined) field()["onUpdate:modelValue"]?.(text);
      await settle();
      field().onBlur?.();
      await settle();
    },
  };
}

void test("a description that could not be saved stays out of the next workspace", async () => {
  const { field, state, visit } = await openSettings();
  server.failNext = true;
  await visit("New shop texts");
  assert.equal(state(), "error");
  await goTo("/modules/lang/workspace?workspace=docs");
  assert.equal(field().modelValue, "Docs texts");
  assert.equal(state(), "idle");
  await visit();
  assert.equal(server.workspaces.docs.description, "Docs texts");
});

void test("a description typed back to the stored one leaves nothing to retry", async () => {
  const { state, visit } = await openSettings();
  server.failNext = true;
  await visit("New shop texts");
  await visit("Shop texts");
  assert.equal(state(), "idle");
});
