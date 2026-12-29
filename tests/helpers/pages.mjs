/**
 * @packageDocumentation
 * What the suites of the pages share: the pages' real components and
 * composables, mounted in a browser's runtime
 * against a small server that keeps texts, refuses a write made on an older
 * text and can fail a request. The DMS's own composables are stand-ins.
 */
import { beforeEach } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { stubBrowserGlobal } from "./browser-globals.mjs";
import { browserMount, history, vue } from "./frontend-runtime.mjs";

const API = "/api/lang/translations";
export const LOCALES = ["en", "fr", "de"];
const LIBRARY = [
  "DmsCardPanel",
  "DmsConfirmModal",
  "DmsContainerFooter",
  "DmsEmptyState",
  "DmsFieldRow",
  "DmsFormRequiredLegend",
  "DmsInputCheckbox",
  "DmsInputText",
  "DmsInputTextarea",
  "DmsNoticeBanner",
  "DmsSaveStatus",
  "DmsSectionPanel",
  "UButton",
  "UDropdownMenu",
  "UFormField",
  "UModal",
  "USkeleton",
  "UTextarea",
];
const SETTLE_MS = 30;
export const settle = () => sleep(SETTLE_MS);

/** @typedef {{ [locale: string]: string }} Texts */
/** @typedef {import("../../frontend-vue/app/types/lang.ts").FlatTranslationRow} Row */
/** @typedef {import("./frontend-runtime.mjs").Read} Read */
/** @typedef {import("./frontend-runtime.mjs").WriteBody} WriteBody */
/** @typedef {{ description?: string | null, kind: string, editable: boolean }} Workspace */
/** @typedef {{ actions?: { onSelect: () => void }[] }} Failure */
/** @typedef {{ title: string, description?: string, actions?: { label: string, onClick: () => void }[] }} Toast */
/** @typedef {{ [name: string]: unknown }} Props */
/** @typedef {{ component: import("vue").Component, title: string, props: Props }} OpenDrawer */

/**
 * What the server holds, and how it answers the next write.
 *
 * @type {{ texts: { [key: string]: Texts }, inherited: { [key: string]: Texts }, workspaces: { [id: string]: Workspace }, editable: boolean, failNext: boolean, failAt: number, hold: Promise<void> | undefined }}
 */
export const server = {
  texts: {},
  inherited: {},
  workspaces: {},
  editable: true,
  failNext: false,
  /** The place of the write refused among the next ones, 0 for none. */
  failAt: 0,
  hold: undefined,
};
/** @type {Failure[]} */
export let failures = [];
/** @type {Toast[]} */
export let toasts = [];
/** @type {import("vue").ShallowRef<OpenDrawer | null>} */
export const drawer = vue.shallowRef(null);

beforeEach(() => {
  server.texts = {
    "a.one": { en: "One" },
    "a.two": { en: "Two", fr: "Deux" },
  };
  server.inherited = {};
  server.workspaces = { shop: { kind: "added", editable: true } };
  server.editable = true;
  server.failNext = false;
  server.failAt = 0;
  server.hold = undefined;
  failures = [];
  toasts = [];
  drawer.value = null;
});

const counts = () => ({
  localeProgress: {},
  localeMissing: {},
  totalKeys: Object.keys(server.texts).length,
  baseMissing: 0,
  incompleteKeys: 0,
});
/** @param {string} key */
export const rowOf = (key) => ({
  key,
  values: { ...server.texts[key] },
  ...(Object.hasOwn(server.inherited, key) && {
    inherited: server.inherited[key],
  }),
});
/** @param {string} id */
const workspaceOf = (id) => ({
  id,
  ...server.workspaces[id],
  defaultLocale: "en",
  locales: LOCALES.map((code) => ({ code })),
  ...counts(),
});

/**
 * @param {string} method
 * @param {WriteBody} body
 */
function write(
  method,
  { path = "", newPath = path, values = {}, expected = {} },
) {
  if (method !== "POST" && !Object.hasOwn(server.texts, path))
    throw Object.assign(new Error("deleted"), {
      data: { code: "key_not_found" },
    });
  const texts = { ...server.texts[path] };
  for (const [code, text] of Object.entries(expected))
    if ((texts[code] ?? null) !== text)
      throw Object.assign(new Error("conflict"), {
        data: { code: "conflict", current: { [code]: texts[code] ?? null } },
      });
  for (const [code, text] of Object.entries(values))
    if (text === null) delete texts[code];
    else texts[code] = text;
  delete server.texts[path];
  server.texts[newPath] = texts;
  return { row: rowOf(newPath), counts: counts() };
}

/** @param {Read} read */
async function respond({ url, method, body = {} }) {
  if (method !== "GET") {
    await server.hold;
    if (server.failNext || server.failAt-- === 1) {
      server.failNext = false;
      throw new Error("offline");
    }
    if (url !== `${API}/workspace`) return write(method, body);
    const { id = "", description } = body;
    server.workspaces[id] = { ...server.workspaces[id], description };
    return workspaceOf(id);
  }
  if (url === `${API}/workspaces`)
    return {
      editable: server.editable,
      publicBaseUrl: "",
      permissions: {},
      workspaces: Object.keys(server.workspaces).map(workspaceOf),
    };
  if (url === `${API}/flat`)
    return {
      defaultLocale: "en",
      locales: LOCALES,
      rows: Object.keys(server.texts).map(rowOf),
      ...counts(),
    };
  return {};
}

/**
 * @param {string} key
 * @param {object | number} [params]
 */
export const t = (key, params) =>
  params === undefined ? key : `${key}${JSON.stringify(params)}`;

/** The DMS drawer: what it holds is in `drawer`, for the page to render. */
const useDrawer = () => ({
  /** @param {{ component: import("vue").Component, componentOptions: Props, title: string }} options */
  open({ component, componentOptions, title }) {
    /** @type {PromiseWithResolvers<void>} */
    const { promise, resolve } = Promise.withResolvers();
    const onSuccess = () => {
      drawer.value = null;
      resolve();
    };
    /** @param {Props} props */
    const draw = (props) => {
      drawer.value = { component, title, props: { ...props, onSuccess } };
    };
    draw(componentOptions);
    return {
      result: promise,
      /** @param {{ componentOptions?: Props }} patch */
      patch: (patch) => {
        if (drawer.value && patch.componentOptions)
          draw(patch.componentOptions);
      },
    };
  },
});

Object.assign(globalThis, {
  useDrawer,
  useI18n: () => ({ t, locale: vue.ref("en"), locales: vue.ref(["en"]) }),
  useToast: () => ({
    /** @param {Toast} toast */
    add: (toast) => toasts.push(toast),
  }),
  useUserRealtime: () => ({ sessionId: vue.ref("own-tab") }),
  useRealtimeTopic() {},
  useUnsavedChanges() {},
  usePageHeaderActions() {},
  useApiErrorPresenter: () => ({
    /**
     * @param {Error} _error
     * @param {Failure} failure
     */
    presentError: (_error, failure) => failures.push(failure),
    /** @param {Error} error */
    resolveError: (error) => ({ message: error.message }),
  }),
  useOverlay: () => ({
    overlays: [],
    create: () => ({ open: async () => null }),
  }),
  useConfirm: () => ({ confirm: async () => true }),
  useConfirmFrom: () => ({ confirmFrom: async () => true }),
  usePermissions: () => ({ hasPermission: () => true }),
  useRegionalFormat: () => ({ formatNumber: String }),
  useKeyboardPlatform: () => ({
    /** @param {string} key */
    keyLabel: (key) => key,
  }),
  combineSaveStates: () => "idle",
});
/** @type {DocumentVisibilityState} */
const visibilityState = "visible";
stubBrowserGlobal("document", {
  visibilityState,
  addEventListener() {},
  removeEventListener() {},
  hasFocus: () => true,
});
stubBrowserGlobal("window", {
  addEventListener() {},
  removeEventListener() {},
  location: { origin: "http://x", href: "http://x/" },
});

const { useWorkspaceFlatSync } =
  await import("../../frontend-vue/app/composables/translation/useWorkspaceFlat.ts");
const { useWorkspaceRoute } =
  await import("../../frontend-vue/app/composables/translation/useWorkspaceRoute.ts");

/**
 * Mounts a component on the page `url`, once the workspaces are read.
 *
 * @param {string} url
 * @param {import("vue").Component} component
 * @param {Props} [props]
 */
export async function mountOn(url, component, props = {}) {
  const isReady = vue.ref(false);
  const page = vue.defineComponent(() => {
    useWorkspaceRoute();
    useWorkspaceFlatSync();
    return () =>
      isReady.value
        ? vue.h(vue.Suspense, null, {
            default: () => vue.h(component, props),
          })
        : null;
  });
  const ui = browserMount(page, { respond, url, library: LIBRARY, t });
  await settle();
  isReady.value = true;
  await settle();
  return ui;
}

/**
 * Mounts what `setup` returns on the page `url`, drawn by `render`.
 *
 * @template Result
 * @param {string} url
 * @param {() => Result} setup
 * @param {(result: Result) => import("vue").VNode | null} [render]
 */
export async function mountSetup(url, setup, render = () => null) {
  /** @type {Result[]} */
  const results = [];
  const ui = await mountOn(
    url,
    vue.defineComponent(() => {
      const result = setup();
      results.push(result);
      return () => render(result);
    }),
  );
  return { ui, ...results[0] };
}

export const MATRIX = "/modules/lang/translations?workspace=shop";
/** @param {string} locale */
export const queueUrl = (locale) =>
  `/modules/lang/language?workspace=shop&locale=${locale}`;

/** @param {string} url */
export async function goTo(url) {
  history.page.url = url;
  await settle();
}
