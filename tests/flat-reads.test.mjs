/**
 * @packageDocumentation
 * The translations of a workspace (the matrix, the queue) and the dialogs a
 * route serves are read with useApiData: the translations by a server
 * render, which hands them to the browser, then row by row as the module's
 * realtime changes name them; a served dialog once its action asks.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { stubBrowserGlobal } from "./helpers/browser-globals.mjs";
import { browserRun, serverRender, vue } from "./helpers/frontend-runtime.mjs";

const workspacesModule =
  await import("../frontend-vue/app/composables/translation/useI18nWorkspaces.ts");
Object.assign(globalThis, workspacesModule);

/** @typedef {(event: object) => void} RealtimeHandler */
/** @type {{ handler: RealtimeHandler | undefined, session: import("vue").Ref<string> }} */
const realtime = { handler: undefined, session: vue.ref("own-tab") };
Object.assign(globalThis, {
  useUserRealtime: () => ({ sessionId: realtime.session }),
  /**
   * @param {string} _topic
   * @param {RealtimeHandler} handler
   */
  useRealtimeTopic: (_topic, handler) => {
    realtime.handler = handler;
  },
});
/** @type {DocumentVisibilityState} */
const visibilityState = "visible";
stubBrowserGlobal(
  "document",
  Object.assign(new EventTarget(), { visibilityState }),
);

const { useWorkspaceFlat, useWorkspaceFlatSync, useLangChanges } =
  await import("../frontend-vue/app/composables/translation/useWorkspaceFlat.ts");

const API = "/api/lang/translations";
const REALTIME_DEBOUNCE_MS = 300;
/** @param {number} totalKeys */
const counts = (totalKeys) => ({
  localeProgress: {},
  localeMissing: {},
  totalKeys,
  baseMissing: 0,
  incompleteKeys: 0,
});
/**
 * @param {string} key
 * @param {string} text
 */
const row = (key, text) => ({ key, values: { en: text } });
const flat = {
  defaultLocale: "en",
  locales: ["en"],
  rows: [row("a", "A"), row("b", "B")],
  ...counts(2),
};

/** @param {import("./helpers/frontend-runtime.mjs").Read} read */
function respond({ url, query }) {
  if (url === `${API}/workspaces`)
    return {
      editable: true,
      publicBaseUrl: "",
      permissions: {},
      workspaces: [{ id: "default", kind: "default", ...counts(2) }],
    };
  if (url === `${API}/flat`) return flat;
  if (url === `${API}/row`)
    return { row: row(query.key, `${query.key} again`), counts: counts(2) };
  return {};
}

/** @param {ReturnType<typeof useWorkspaceFlat>} translations */
const keysOf = (translations) =>
  translations.flat.value.rows.map((entry) => entry.values.en).join(",");

void test("the matrix reads the translations on the server and hands them over", async () => {
  const render = await serverRender(
    () => {
      const translations = useWorkspaceFlat();
      useWorkspaceFlatSync();
      return () => vue.h("p", keysOf(translations));
    },
    { url: "/modules/lang/translations?workspace=default", respond },
  );
  assert.deepEqual(render.reads.sort(), [
    `GET ${API}/flat`,
    `GET ${API}/workspaces`,
  ]);
  assert.deepEqual(render.untransferred, []);
  assert.match(render.html, /A,B/);
});

void test("a block that only shows the translations reads none of them", async () => {
  const render = await serverRender(
    () => {
      const translations = useWorkspaceFlat();
      return () => vue.h("p", String(translations.isLoaded.value));
    },
    { respond },
  );
  assert.ok(!render.reads.includes(`GET ${API}/flat`));
  assert.match(render.html, /false/);
});

void test("a key write's answer goes into the translations and the list's figures", async () => {
  const render = await serverRender(
    async () => {
      const translations = useWorkspaceFlat();
      const workspaces = useI18nWorkspaces();
      useWorkspaceFlatSync();
      await workspaces.fetchWorkspaces();
      await translations.refresh();
      translations.applyRow("default", "c", {
        row: row("c", "C"),
        counts: counts(3),
      });
      return () =>
        vue.h(
          "p",
          `${keysOf(translations)}|${workspaces.workspaces.value[0].totalKeys}`,
        );
    },
    { respond },
  );
  assert.match(render.html, /A,B,C\|3/);
  assert.match(JSON.stringify(render.payload.data), /"totalKeys":3/);
});

void test("a realtime change reads just the rows it names, and skips the tab's own echo", async () => {
  const run = browserRun(
    () => {
      const translations = useWorkspaceFlat();
      useWorkspaceFlatSync();
      useLangChanges();
      return translations;
    },
    { respond },
  );
  await sleep(10);
  const flatReads = () =>
    run.reads.filter((read) => read.url !== `${API}/workspaces`);
  assert.deepEqual(
    flatReads().map((read) => read.url),
    [`${API}/flat`],
  );

  realtime.handler({
    type: "changed",
    payload: { session: "own-tab", keys: ["a"] },
  });
  realtime.handler({
    type: "changed",
    payload: { session: "other", keys: ["b"] },
  });
  await sleep(REALTIME_DEBOUNCE_MS + 50);

  assert.deepEqual(
    flatReads().map((read) => `${read.url}?${new URLSearchParams(read.query)}`),
    [`${API}/flat?workspace=default`, `${API}/row?workspace=default&key=b`],
  );
  assert.equal(keysOf(run.result), "A,b again");
  run.stop();
});

/**
 * The translations in a browser, over a server whose texts change and whose
 * next answer waits for `release`.
 */
function liveRun() {
  /** @type {{ [key: string]: string }} */
  const texts = { a: "A", b: "B" };
  /** @type {PromiseWithResolvers<void> | undefined} */
  let held;
  const run = browserRun(
    () => {
      const translations = useWorkspaceFlat();
      useWorkspaceFlatSync();
      return translations;
    },
    {
      /** @param {import("./helpers/frontend-runtime.mjs").Read} read */
      async respond(read) {
        const answer =
          read.url === `${API}/flat`
            ? {
                ...flat,
                rows: Object.keys(texts).map((key) => row(key, texts[key])),
              }
            : read.url === `${API}/row`
              ? {
                  row: row(read.query.key, texts[read.query.key]),
                  counts: counts(2),
                }
              : respond(read);
        if (read.url !== `${API}/workspaces`) await held?.promise;
        return answer;
      },
    },
  );
  return {
    run,
    texts,
    hold: () => {
      held = Promise.withResolvers();
    },
    release: () => {
      held?.resolve();
      held = undefined;
    },
    /** @param {string[][]} messages The keys each message names. */
    hear: async (...messages) => {
      for (const keys of messages)
        realtime.handler({
          type: "changed",
          payload: { session: "other", keys },
        });
      await sleep(REALTIME_DEBOUNCE_MS + 50);
    },
    /** @param {string} endpoint */
    readsOf: (endpoint) =>
      run.reads.filter((read) => read.url === `${API}/${endpoint}`).length,
  };
}

/** @param {number} count */
const manyKeys = (count) =>
  Array.from({ length: count }, (_, index) => `key${index}`);

void test("a change heard while another one is read is read too", async () => {
  const { run, texts, hold, release, hear } = liveRun();
  await sleep(10);
  hold();
  texts.a = "A2";
  await hear(["a"]);
  texts.b = "B2";
  await hear(["b"]);
  release();
  await sleep(50);
  assert.equal(keysOf(run.result), "A2,B2");
  run.stop();
});

void test("a text saved while the translations are read stays on screen", async () => {
  const { run, texts, hold, release, hear } = liveRun();
  await sleep(10);
  hold();
  texts.b = "B2";
  await hear(["b"]);
  texts.a = "Mine";
  run.result.applyRow("default", "a", {
    row: row("a", "Mine"),
    counts: counts(2),
  });
  release();
  await sleep(REALTIME_DEBOUNCE_MS + 100);
  assert.equal(keysOf(run.result), "Mine,B2");
  run.stop();
});

void test("messages that only together name more than 20 keys are read whole, once", async () => {
  const { run, texts, hear, readsOf } = liveRun();
  await sleep(10);
  const keys = manyKeys(21);
  for (const key of keys) texts[key] = "new";
  await hear(keys.slice(0, 7), keys.slice(7, 14), keys.slice(14));
  run.stop();
  assert.deepEqual(
    { flat: readsOf("flat"), row: readsOf("row") },
    { flat: 2, row: 0 },
  );
  assert.equal(
    keysOf(run.result),
    ["A", "B", ...keys.map(() => "new")].join(","),
  );
});

void test("20 changed keys are read row by row, a key named twice counting once", async () => {
  const { run, texts, hear, readsOf } = liveRun();
  await sleep(10);
  const keys = manyKeys(20);
  for (const key of keys) texts[key] = "new";
  await hear(keys.slice(0, 15), keys.slice(5));
  run.stop();
  assert.deepEqual(
    { flat: readsOf("flat"), row: readsOf("row") },
    { flat: 1, row: 20 },
  );
});

void test("a text saved while many changes are read whole is read again after them", async () => {
  const { run, texts, hold, release, hear } = liveRun();
  await sleep(10);
  hold();
  const keys = manyKeys(21);
  for (const key of keys) texts[key] = "new";
  await hear(keys);
  texts.a = "Mine";
  run.result.applyRow("default", "a", {
    row: row("a", "Mine"),
    counts: counts(23),
  });
  release();
  await sleep(50);
  const beforeNextBurst = keysOf(run.result);
  await sleep(REALTIME_DEBOUNCE_MS);
  run.stop();
  const expected = ["Mine", "B", ...keys.map(() => "new")].join(",");
  assert.equal(beforeNextBurst, expected);
  assert.equal(keysOf(run.result), expected);
});
