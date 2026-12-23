/**
 * @packageDocumentation
 * A server render of the Language page shows the key its queue stands on, as
 * the browser's first render will: the translations arrive after the setup,
 * and a pass started only in the browser would first tell that the language
 * is fully translated.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { serverRender, vue } from "./helpers/frontend-runtime.mjs";

Object.assign(globalThis, {
  useUserRealtime: () => ({ sessionId: vue.ref("own-tab") }),
  useRealtimeTopic: () => {},
});
const { useWorkspaceFlatSync } =
  await import("../frontend-vue/app/composables/translation/useWorkspaceFlat.ts");
const { useQueueSession } =
  await import("../frontend-vue/app/composables/translation/useQueueSession.ts");

const API = "/api/lang/translations";
const UP_NEXT = 4;
const ROWS = [
  { key: "a.done", values: { en: "Done", fr: "Fait" } },
  { key: "a.first", values: { en: "First" } },
  { key: "a.second", values: { en: "Second" } },
];

/** @param {import("./helpers/frontend-runtime.mjs").Read} read */
function respond({ url }) {
  if (url === `${API}/workspaces`)
    return {
      editable: true,
      publicBaseUrl: "",
      permissions: {},
      workspaces: [{ id: "default", kind: "default", totalKeys: 3 }],
    };
  if (url === `${API}/flat`)
    return {
      defaultLocale: "en",
      locales: ["en", "fr"],
      rows: ROWS,
      localeProgress: {},
      localeMissing: {},
      totalKeys: 3,
      baseMissing: 0,
      incompleteKeys: 2,
    };
  return {};
}

/** @param {string} query */
async function renderQueue(query) {
  const { html } = await serverRender(
    () => {
      useWorkspaceFlatSync();
      const { current, upNext, isFinished } = useQueueSession(UP_NEXT);
      return () =>
        vue.h(
          "p",
          `${current.value?.key} then ${upNext.value.map(({ row }) => row.key).join()} finished:${isFinished.value}`,
        );
    },
    { url: `/modules/lang/language?workspace=default&${query}`, respond },
  );
  return html;
}

void test("a server render stands on the first missing key, or on the key of the URL", async () => {
  assert.match(
    await renderQueue("locale=fr"),
    /a\.first then a\.second finished:false/,
  );
  assert.match(
    await renderQueue("locale=fr&key=a.second"),
    /a\.second then a\.first finished:false/,
  );
});

void test("a server render says a language is finished only when no key is left", async () => {
  assert.match(
    await renderQueue("locale=fr&mode=issues"),
    /undefined then {2}finished:true/,
  );
});
