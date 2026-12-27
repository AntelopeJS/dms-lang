/**
 * @packageDocumentation
 * The overview and the settings of a workspace.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { vue } from "./helpers/frontend-runtime.mjs";
import { goTo, mountOn, server, settle } from "./helpers/pages.mjs";

const { default: WorkspaceGeneral } =
  await import("../frontend-vue/app/components/WorkspaceGeneral.vue");
const { default: WorkspaceScope } =
  await import("../frontend-vue/app/components/WorkspaceScope.vue");
const { default: NamespaceCoverage } =
  await import("../frontend-vue/app/components/NamespaceCoverage.vue");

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

const OVERVIEW = "/modules/lang/overview?workspace=shop";

void test("the namespace heatmap says it could not load, and loads again on demand", async () => {
  let reads = 0;
  Object.assign(globalThis, {
    useChartFetch: () => ({
      data: vue.ref(null),
      isLoading: vue.ref(false),
      error: vue.ref(new Error("500")),
      refresh: async () => {
        reads += 1;
      },
    }),
  });
  const ui = await mountOn(OVERVIEW, NamespaceCoverage);
  assert.equal(ui.propsOf("USkeleton").length, 0);
  ui.propsOf("DmsEmptyState")[0].actions?.[0].onClick();
  assert.equal(reads, 1);
});

void test("a read-only server offers no first step it would refuse", async () => {
  server.texts = {};
  const firstSteps = async () => {
    const ui = await mountOn(OVERVIEW, WorkspaceScope);
    return ui.propsOf("DmsEmptyState")[0].actions?.length;
  };
  assert.equal(await firstSteps(), 2);
  server.editable = false;
  assert.equal(await firstSteps(), 0);
});
