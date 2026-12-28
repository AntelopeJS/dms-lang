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

void test("a description typed back to the stored one leaves nothing to retry", async () => {
  server.workspaces.shop.description = "Shop texts";
  const ui = await mountOn(
    "/modules/lang/workspace?workspace=shop",
    WorkspaceGeneral,
  );
  /** @param {string} text */
  const describe = async (text) => {
    const field = ui.propsOf("DmsInputTextarea")[0];
    field.onFocus?.();
    field["onUpdate:modelValue"]?.(text);
    await settle();
    field.onBlur?.();
    await settle();
  };
  const state = () => ui.propsOf("DmsSaveStatus")[0].state;
  server.failNext = true;
  await describe("New shop texts");
  assert.equal(state(), "error");
  await describe("Shop texts");
  assert.equal(state(), "idle");
});

void test("a description left by Back while it was typed is saved in its own workspace", async () => {
  server.workspaces.shop.description = "Shop texts";
  server.workspaces.blog = {
    ...server.workspaces.shop,
    description: "Blog texts",
  };
  const ui = await mountOn(
    "/modules/lang/workspace?workspace=shop",
    WorkspaceGeneral,
  );
  const field = ui.propsOf("DmsInputTextarea")[0];
  field.onFocus?.();
  field["onUpdate:modelValue"]?.("New shop texts");
  await goTo("/modules/lang/workspace?workspace=blog");
  field.onBlur?.();
  await settle();
  assert.equal(server.workspaces.shop.description, "New shop texts");
  assert.equal(server.workspaces.blog.description, "Blog texts");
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
