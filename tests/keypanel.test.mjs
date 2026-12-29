/**
 * @packageDocumentation
 * The key panel of the matrix: `useKeyPanel` opens it as a DMS drawer, and
 * `KeyEditorDrawer` is its body. The DMS's own composables are stand-ins
 * that record what the panel asks of them.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { stubBrowserGlobal } from "./helpers/browser-globals.mjs";
import {
  browserRun,
  history,
  serverRender,
  vue,
} from "./helpers/frontend-runtime.mjs";

const ORIGIN = "http://frontend.local";
/**
 * @typedef {object} Header What the panel's body reports of the key it shows.
 * @property {string} key
 * @property {string} crumbs
 * @property {number} missingCount
 * @property {number} issueCount
 * @property {string} placeholders
 * @property {number} index
 * @property {number} total
 * @property {boolean} hasPrevious
 * @property {boolean} hasNext
 * @property {() => void} previous
 * @property {() => void} next
 */
/**
 * @typedef {object} DrawerOptions
 * @property {string} title
 * @property {string} containerId
 * @property {string} sizeKey
 * @property {object} component
 * @property {object} rowHeader
 * @property {{ onHeader: (shown: Header) => void }} componentOptions
 */
/**
 * @typedef {object} DrawerPatch
 * @property {{ navigation: { next: () => void, prev: () => void } }} [rowHeader]
 * @property {{ workspace?: string, open?: boolean }} [componentOptions]
 */
/**
 * @typedef {object} Drawer
 * @property {DrawerOptions} options
 * @property {DrawerPatch[]} patches
 * @property {Promise<void>} result
 * @property {() => void} close
 * @property {(patch: DrawerPatch) => number} patch
 */

/** @type {Drawer[]} */
const drawers = [];
/**
 * @param {string} key
 * @param {object} [params]
 */
const translate = (key, params) =>
  params === undefined ? key : `${key}${JSON.stringify(params)}`;

/** The DMS drawer: each opening, with the patches it receives, closed on demand. */
function useDrawer() {
  return {
    /** @param {DrawerOptions} options */
    open(options) {
      /** @type {PromiseWithResolvers<void>} */
      const { promise, resolve } = Promise.withResolvers();
      /** @type {Drawer} */
      const drawer = {
        options,
        patches: [],
        result: promise,
        close: resolve,
        patch: (patch) => drawer.patches.push(patch),
      };
      drawers.push(drawer);
      return drawer;
    },
  };
}

Object.assign(globalThis, {
  useDrawer,
  useUserRealtime: () => ({ sessionId: vue.ref("own-tab") }),
  useRealtimeTopic: () => {},
  useI18n: () => ({ t: translate, locale: vue.ref("en") }),
  useToast: () => ({ add() {} }),
  useApiErrorPresenter: () => ({
    presentError() {},
    resolveError: () => null,
  }),
  useOverlay: () => ({ create: () => ({ open: () => ({ result: null }) }) }),
  useConfirm: () => ({ confirm: async () => true }),
  usePermissions: () => ({ hasPermission: () => true }),
  useUnsavedChanges: () => {},
  useKeyboardPlatform: () => ({
    /** @param {string} key */
    keyLabel: (key) => key,
  }),
});
/** @type {DocumentVisibilityState} */
const visibilityState = "visible";
stubBrowserGlobal("document", { visibilityState, addEventListener: () => {} });
stubBrowserGlobal("window", {
  history: { back: () => history.visits.push({ kind: "back" }) },
  location: {
    origin: ORIGIN,
    get href() {
      return new URL(history.page.url ?? "/", ORIGIN).href;
    },
  },
  addEventListener: () => {},
});
Object.assign(
  globalThis,
  await import("../frontend-vue/app/utils/translations.ts"),
  await import("../frontend-vue/app/utils/keySaves.ts"),
  await import("../frontend-vue/app/utils/keySaveErrors.ts"),
  await import("../frontend-vue/app/composables/translation/useI18nWorkspaces.ts"),
  await import("../frontend-vue/app/composables/translation/useLangLinks.ts"),
  await import("../frontend-vue/app/composables/translation/useWorkspaceRoute.ts"),
  await import("../frontend-vue/app/composables/translation/useWorkspaceFlat.ts"),
  await import("../frontend-vue/app/composables/translation/useLocaleNames.ts"),
  await import("../frontend-vue/app/composables/translation/useMutationToast.ts"),
  await import("../frontend-vue/app/composables/translation/useWorkspaceContext.ts"),
  await import("../frontend-vue/app/composables/translation/useWorkspaceLabel.ts"),
  await import("../frontend-vue/app/composables/translation/useKeyActions.ts"),
);

const { useKeyPanel } =
  await import("../frontend-vue/app/build/composables/useKeyPanel.ts");
const { default: KeyEditorDrawer } =
  await import("../frontend-vue/app/build/components/KeyEditorDrawer.vue");
const { default: KeyStatus } =
  await import("../frontend-vue/app/build/components/KeyStatus.vue");
const { NAMESPACE_SEPARATOR } =
  await import("../frontend-vue/app/utils/translations.ts");

const API = "/api/lang/translations";
const PAGE = "/modules/lang/translations?workspace=default";
const KEYS = ["home.title", "home.cta", "footer.legal"];

/** @param {import("./helpers/frontend-runtime.mjs").Read} read */
function respond({ url }) {
  if (url === `${API}/workspaces`)
    return {
      editable: true,
      publicBaseUrl: "",
      permissions: {},
      workspaces: [
        {
          id: "default",
          kind: "default",
          editable: true,
          totalKeys: KEYS.length,
          defaultLocale: "en",
          locales: [{ code: "en" }, { code: "fr" }],
        },
      ],
    };
  if (url === `${API}/flat`)
    return {
      defaultLocale: "en",
      locales: ["en", "fr"],
      rows: KEYS.map((key) => ({ key, values: { en: key, fr: key } })),
      localeProgress: {},
      localeMissing: {},
      totalKeys: KEYS.length,
      baseMissing: 0,
      incompleteKeys: 0,
    };
  return {};
}

/** The key panel of a matrix whose keys are `KEYS`, on the matrix's page. */
function openPanel() {
  drawers.length = 0;
  return browserRun(
    () =>
      useKeyPanel({
        keys: () => KEYS,
        editable: () => true,
        manageKeys: () => true,
        canOverride: () => false,
        onOverride() {},
        onKeep() {},
      }),
    { respond, url: PAGE },
  );
}

/**
 * What the panel's body reports of the key it shows, as `KeyEditorDrawer` does.
 *
 * @param {number} index
 */
const header = (index) => ({
  key: "home.cta",
  crumbs: "home",
  missingCount: 1,
  issueCount: 2,
  placeholders: "{name}",
  index,
  total: KEYS.length,
  hasPrevious: index > 0,
  hasNext: index < KEYS.length - 1,
  previous: () => {},
  next: () => {},
});

void test("the key panel opens every key in one drawer, under one id, so the DMS keeps its width", async () => {
  const run = openPanel();
  await run.result.open({ key: "home.title" });
  drawers[0].close();
  await sleep(0);
  await run.result.open({ key: "footer.legal" });
  run.stop();
  const [first, second] = drawers.map(({ options }) => options);
  assert.ok(first.containerId, "the drawer has an id");
  assert.equal(second.containerId, first.containerId);
  assert.equal(second.sizeKey, first.sizeKey);
  assert.equal(first.sizeKey, first.containerId);
  assert.equal(first.component, KeyEditorDrawer);
  assert.deepEqual(
    drawers.map(({ options }) => options.title),
    ["home.title", "footer.legal"],
  );
});

void test("closing the key panel replaces the URL instead of going Back, which renders the page anew", async () => {
  const run = openPanel();
  await run.result.open({ key: "home.cta" });
  assert.deepEqual(history.visits, [
    { kind: "push", url: `${PAGE}&key=home.cta` },
  ]);
  drawers[0].close();
  await sleep(0);
  run.stop();
  assert.deepEqual(history.visits.at(-1), { kind: "replace", url: PAGE });
  assert.equal(history.visits.length, 2);
});

void test("the key panel's header is the DMS row header: the key in its look, then its place among the keys", async () => {
  const run = openPanel();
  await run.result.open({ key: "home.cta" });
  const [drawer] = drawers;
  const look = {
    titleClass: "font-label",
    titleBreakAfter: NAMESPACE_SEPARATOR,
    subtitleClass: "font-label",
  };
  assert.deepEqual(drawer.options.rowHeader, { title: "home.cta", ...look });
  const shown = header(1);
  drawer.options.componentOptions.onHeader(shown);
  drawer.options.componentOptions.onHeader(header(-1));
  run.stop();
  const [placed, unplaced] = drawer.patches.map((patch) => patch.rowHeader);
  assert.deepEqual(placed, {
    title: "home.cta",
    ...look,
    subtitle: "home",
    component: KeyStatus,
    componentOptions: {
      missingCount: 1,
      issueCount: 2,
      placeholders: "{name}",
    },
    positionLabel: "$dms_lang.drawer.position",
    navigation: {
      index: 1,
      total: KEYS.length,
      hasPrev: true,
      hasNext: true,
      prev: shown.previous,
      next: shown.next,
    },
  });
  assert.equal(
    "navigation" in unplaced,
    false,
    "a key off the list has no steps",
  );
  assert.equal("positionLabel" in unplaced, false);
});

/**
 * Nuxt UI's form field as far as the panel uses it: its label slot, then the
 * field it labels. Nuxt UI points the label at the field's `id`.
 */
const FormField = vue.defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      vue.h("UFormField", [
        vue.h("span", { "data-form-label": "" }, slots.label?.()),
        slots.default?.(),
      ]),
});

/** The server render of the panel's body showing `KEYS[1]`, and the headers it reported. */
async function renderBody() {
  /** @type {Header[]} */
  const headers = [];
  const render = await serverRender(
    () => {
      const { appContext } = vue.getCurrentInstance();
      appContext.config.globalProperties.$t = translate;
      appContext.app.component("UFormField", FormField);
      useWorkspaceFlatSync();
      return () =>
        vue.h(KeyEditorDrawer, {
          keys: KEYS,
          workspace: "default",
          startIndex: 1,
          editable: true,
          manageKeys: true,
          onHeader: (/** @type {Header} */ shown) => headers.push(shown),
        });
    },
    { url: `${PAGE}&key=home.cta`, respond },
  );
  return { html: render.html, headers };
}

void test("every language field of the key panel is labelled by its name", async () => {
  const { html } = await renderBody();
  const fields = [
    ...html.matchAll(
      /<UFormField><span data-form-label>(.*?)<\/span>(?:<!--\[-->)?<UTextarea id="([^"]+)"/gs,
    ),
  ].map((m) => ({
    label: m[1]
      .replaceAll(/<[^>]*>/g, " ")
      .trim()
      .split(/\s+/),
    id: m[2],
  }));
  assert.equal(
    new Set(fields.map(({ id }) => id)).size,
    2,
    "one field per language",
  );
  assert.deepEqual(
    fields.map(({ label }) => label),
    [
      ["EN", "English", "en"],
      ["FR", "Français", "fr"],
    ],
  );
});

void test("the key panel's body hands the DMS row header the key's place among the keys", async () => {
  const { headers } = await renderBody();
  assert.deepEqual(
    headers.map(({ key, index, total }) => ({ key, index, total })).at(-1),
    { key: "home.cta", index: 1, total: KEYS.length },
  );
});

void test("the key panel's footer is the DMS container footer, with the save button", async () => {
  const { html } = await renderBody();
  const footer = html.match(
    /<DmsContainerFooter data-key-panel-footer>(.*)<\/DmsContainerFooter>/s,
  )?.[1];
  assert.ok(footer, "the body ends in the DMS footer");
  assert.match(footer, /label="dms_lang\.drawer\.save"/);
});

void test("the key panel lays out by the drawer's width, not the window's", async () => {
  const { html } = await renderBody();
  const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) =>
    m[1].split(/\s+/),
  );
  assert.ok(
    classes.some((name) => name.startsWith("@")),
    "container queries",
  );
  assert.deepEqual(
    classes.filter((name) => /^(sm|md|lg|xl|2xl):/.test(name)),
    [],
  );
});

void test("switching workspace while the key panel is open re-patches when the key exists and closes when it does not", async () => {
  drawers.length = 0;
  /** @type {string[]} */
  const unknown = [];
  /** @type {Map<string, Set<string>>} */
  const knownByWorkspace = new Map([
    ["default", new Set(["home.title", "home.cta"])],
    ["shop", new Set(["home.cta"])],
    ["empty", new Set()],
  ]);
  const run = browserRun(
    () => {
      const { selectedWorkspace } = useI18nWorkspaces();
      useWorkspaceFlatSync();
      const panel = useKeyPanel({
        keys: () => [...(knownByWorkspace.get(selectedWorkspace.value) ?? [])],
        editable: () => true,
        manageKeys: () => true,
        canOverride: () => false,
        isKnown: (key) =>
          knownByWorkspace.get(selectedWorkspace.value)?.has(key) ?? false,
        onUnknown: (key) => unknown.push(key),
        onOverride() {},
        onKeep() {},
      });
      return { panel, selectedWorkspace };
    },
    { respond, url: PAGE },
  );
  await sleep(20);
  await run.result.panel.open({ key: "home.cta" });
  const [drawer] = drawers;
  assert.equal(drawer.patches.length, 0);

  run.result.selectedWorkspace.value = "shop";
  await sleep(20);
  assert.equal(drawer.patches.length, 1);
  assert.equal(drawer.patches[0].componentOptions?.workspace, "shop");

  run.result.selectedWorkspace.value = "empty";
  await sleep(20);
  run.stop();
  assert.deepEqual(unknown, ["home.cta"]);
  assert.equal(drawer.patches.at(-1)?.componentOptions?.open, false);
});
