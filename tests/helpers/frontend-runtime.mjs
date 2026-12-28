/**
 * @packageDocumentation
 * The frontend's composables on the renderer's real data layer and the
 * DMS's real `useApiData`, as installed at the root (`@antelopejs/dms-frontend`,
 * `@antelopejs/dms`), for the tests that render them on a server: what a
 * render reads from the backend, and what it hands the browser.
 *
 * TypeScript is transpiled as it loads (the renderer's and the DMS's sources
 * live in node_modules, where Node strips no types), `#dms/frontend-module`
 * is the renderer's, Vue is the renderer's own copy, and what the renderer
 * reads of Inertia and vue-i18n, in the browser only, is replaced: Inertia's
 * router by a history that records each visit and moves the page to it,
 * vue-i18n by a `useI18n` that throws. A `.vue` file is compiled by the
 * renderer's Vue compiler, its template inlined in its setup, as Vite
 * compiles it. The application's auto-imports the composables call (Vue's
 * API, the renderer's and the DMS layers') are globals.
 */
import { registerHooks } from "node:module";
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

/**
 * Their own location, where pnpm puts what they import.
 *
 * @param {string} path
 */
const installed = (path) =>
  pathToFileURL(
    realpathSync(
      fileURLToPath(
        new URL(`../../node_modules/@antelopejs/${path}`, import.meta.url),
      ),
    ),
  ).href;
const RENDERER = installed("dms-frontend/templates/vue/frontend-module.ts");
/** @type {{ [specifier: string]: string }} */
const BROWSER_ONLY = {
  "@inertiajs/vue3":
    "const history = () => globalThis.__INERTIA_HISTORY__; export const Link = {}; export const router = { visit: (url, options) => history().go('visit', url, options), push: (options) => history().go('push', options.url, options), replace: (options) => history().go('replace', options.url, options), on: () => () => {} }; export const usePage = () => history().page;",
  "vue-i18n":
    "export function useI18n() { throw new Error('vue-i18n is not available in these tests') }",
};

/**
 * The script of a single-file component, its template inlined, in TypeScript.
 *
 * @param {string} path
 */
function compileComponent(path) {
  const { descriptor } = sfc.parse(readFileSync(path, "utf8"), {
    filename: path,
  });
  return sfc.compileScript(descriptor, {
    id: path,
    inlineTemplate: true,
  }).content;
}

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "#dms/frontend-module")
      return { url: RENDERER, shortCircuit: true };
    if (Object.hasOwn(BROWSER_ONLY, specifier))
      return {
        url: `data:text/javascript,${encodeURIComponent(BROWSER_ONLY[specifier])}`,
        shortCircuit: true,
      };
    if (specifier.startsWith("@nuxt/ui/components/"))
      return {
        url: `data:text/javascript,${encodeURIComponent(`export default ${JSON.stringify({ name: specifier })}`)}`,
        shortCircuit: true,
      };
    if (specifier === "vue" || specifier.startsWith("vue/"))
      return next(specifier, { ...context, parentURL: RENDERER });
    const relative = specifier.startsWith(".");
    if (
      relative &&
      /\.(ts|vue)$/.test(context.parentURL ?? "") &&
      !/\.\w+$/.test(specifier)
    )
      return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith("file:") || !/\.(ts|vue)$/.test(url))
      return next(url, context);
    const path = fileURLToPath(url);
    const { outputText } = ts.transpileModule(
      path.endsWith(".vue")
        ? compileComponent(path)
        : readFileSync(path, "utf8"),
      {
        fileName: path.endsWith(".vue") ? `${path}.ts` : path,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          verbatimModuleSyntax: false,
        },
      },
    );
    const source = outputText.replaceAll(
      "import.meta.env",
      "globalThis.__VITE_ENV__",
    );
    return { format: "module", source, shortCircuit: true };
  },
});

const vue = await import("vue");
const sfc = await import("vue/compiler-sfc");
sfc.registerTS(() => ts);

/** @typedef {{ [name: string]: string }} Query The query of a backend read: names and their text. */
/** @typedef {{ [locale: string]: string | null }} WrittenTexts */
/** @typedef {{ path?: string, newPath?: string, values?: WrittenTexts, expected?: WrittenTexts, id?: string, description?: string | null }} WriteBody The body of a write to a key or a workspace. */
/** @typedef {{ url: string, method: string, query: Query, body?: WriteBody }} Read */
/** @typedef {(read: Read) => unknown} Respond */
/** @typedef {{ onFinish?: () => void }} VisitOptions */
/** @typedef {{ url: string | undefined }} Page */
/** @typedef {{ kind: string, url?: string | undefined }} Visit */

/** @type {Page} */
const initialPage = { url: undefined };

/**
 * The browser's history as Inertia keeps it: the page's URL, and each visit
 * made, by kind (`push`, `replace`, or a server `visit`), in order.
 */
export const history = {
  page: vue.reactive(initialPage),
  /** @type {Visit[]} */
  visits: [],
  /**
   * @param {string} kind
   * @param {string | undefined} url
   * @param {VisitOptions} options
   */
  go(kind, url, options) {
    history.visits.push({ kind, url });
    history.page.url = url;
    options.onFinish?.();
  },
};
globalThis.__INERTIA_HISTORY__ = history;
const { renderToString } = await import("vue/server-renderer");
const engine =
  await import("../../node_modules/@antelopejs/dms-frontend/templates/vue/frontend-module.ts");
const { useApiData } =
  await import("../../node_modules/@antelopejs/dms/frontend-vue/layers/dms-core/app/composables/auth/useApiData.ts");

/** @type {(Read & { response: unknown })[]} */
const reads = [];
/** @type {Respond} */
let backend = () => ({});

for (const [name, value] of Object.entries(vue))
  if (/^[a-z]/.test(name)) globalThis[name] = value;
Object.assign(globalThis, {
  useDmsFetch: engine.useDmsFetch,
  useDmsAsyncData: engine.useDmsAsyncData,
  useApiData,
  useAuthFetch: () => ({
    /**
     * @param {string} url
     * @param {{ method?: string, query?: Query, body?: WriteBody }} [options]
     */
    async $authFetch(url, options = {}) {
      /** @type {Read} */
      const read = {
        url,
        method: (options.method ?? "GET").toUpperCase(),
        query: options.query ?? {},
        ...(options.body && { body: options.body }),
      };
      const response = await Promise.resolve(backend(read));
      reads.push({ ...read, response });
      return response;
    },
  }),
});

/**
 * The requests the payload carries the responses of. The renderer keys a
 * request by a digest the page does not reveal, so a request is matched by
 * its response.
 *
 * @param {ReturnType<typeof engine.serializeDmsPayload>} payload
 * @param {{ request: string, response: unknown }[]} answered
 */
function transferredRequests(payload, answered) {
  const carried = new Set(
    Object.values({ ...payload.data, ...payload.errors }).map((value) =>
      JSON.stringify(value),
    ),
  );
  return answered
    .filter(({ response }) => carried.has(JSON.stringify(response)))
    .map(({ request }) => request);
}

/**
 * Renders on a server, for the page `url`, a component whose setup is
 * `setup` and whose HTML is what `setup` returns, answering each backend
 * request with `respond`.
 *
 * @param {() => import("vue").RenderFunction | Promise<import("vue").RenderFunction>} setup
 * @param {{ url?: string, respond?: Respond }} [options]
 */
export async function serverRender(setup, { url = "/", respond } = {}) {
  backend = respond ?? (() => ({}));
  reads.length = 0;
  globalThis.__VITE_ENV__ = { SSR: true };
  const runtime = engine.createDmsFrontendRuntime(undefined, {}, true);
  runtime.route.fullPath = url;
  const app = vue.createSSRApp({ setup: () => setup() });
  engine.provideDmsFrontendRuntime(app, runtime);
  app.config.warnHandler = () => {};
  const html = await renderToString(app);
  const payload = engine.serializeDmsPayload(runtime);
  const answered = reads.map((read) => ({
    request: `${read.method} ${read.url}`,
    response: read.response,
  }));
  const made = answered.map(({ request }) => request);
  const transferred = transferredRequests(payload, answered);
  return {
    html,
    payload,
    redirect: runtime.serverRedirect,
    reads: made,
    untransferred: made.filter((read) => !transferred.includes(read)),
  };
}

/**
 * Runs `setup` in a browser's runtime, as a component's setup does, with no
 * server render before it, on the page `url`, answering each backend request
 * with `respond`.
 * `reads` lists the requests made so far, with their query.
 *
 * @template Result
 * @param {() => Result} setup
 * @param {{ respond?: Respond, url?: string }} [options]
 */
export function browserRun(setup, { respond, url } = {}) {
  backend = respond ?? (() => ({}));
  reads.length = 0;
  history.page.url = url;
  history.visits.length = 0;
  globalThis.__VITE_ENV__ = { SSR: false };
  const runtime = engine.createDmsFrontendRuntime(undefined, undefined, false);
  const app = vue.createApp({});
  engine.provideDmsFrontendRuntime(app, runtime);
  const scope = vue.effectScope();
  const result = app.runWithContext(() => scope.run(setup));
  return { result, reads, stop: () => scope.stop() };
}

/** @typedef {{ label: string, onClick: () => void }} MountedAction */
/**
 * What the pages pass to the components of the DMS and Nuxt UI, as far as
 * the tests read it.
 *
 * @typedef {object} MountedProps
 * @property {string} [id]
 * @property {string} [label]
 * @property {string} [title]
 * @property {string} [description]
 * @property {string} [help]
 * @property {string | null} [error]
 * @property {string} [state]
 * @property {string} [to]
 * @property {boolean} [disabled]
 * @property {boolean} [dismissible]
 * @property {{ disabled?: boolean }} [close]
 * @property {string | boolean} [modelValue]
 * @property {string} [model-value]
 * @property {MountedAction[]} [actions]
 * @property {() => void} [onClick]
 * @property {() => void} [onFocus]
 * @property {() => void} [onBlur]
 * @property {(event: { preventDefault: () => void }) => void} [onMousedown]
 * @property {(value: string | boolean) => void} [onUpdate:modelValue]
 */
/**
 * A node of the tree `browserMount` renders into: its type, the props Vue set
 * on it and its children. A component of the DMS or Nuxt UI is a node of its
 * own name, the content of its slots under it.
 *
 * @typedef {object} MountedNode
 * @property {string} type
 * @property {MountedProps} props
 * @property {MountedNode[]} children
 * @property {MountedNode | null} parent
 * @property {() => null} querySelector
 */

/**
 * @param {string} type
 * @returns {MountedNode}
 */
const mountedNode = (type) => ({
  type,
  props: {},
  children: [],
  parent: null,
  querySelector: () => null,
});

/** @param {MountedNode} node */
function detach(node) {
  if (node.parent)
    node.parent.children = node.parent.children.filter(
      (child) => child !== node,
    );
  node.parent = null;
}

/** @type {import("vue").RendererOptions<MountedNode, MountedNode>} */
const treeOperations = {
  createElement: (type) => mountedNode(type),
  createText: () => mountedNode("#text"),
  createComment: () => mountedNode("#comment"),
  setText() {},
  setElementText(node) {
    node.children = [];
  },
  insert(node, parent, anchor) {
    detach(node);
    node.parent = parent;
    const index = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(index < 0 ? parent.children.length : index, 0, node);
  },
  remove: (node) => detach(node),
  parentNode: (node) => node.parent,
  nextSibling: (node) =>
    node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  patchProp(node, name, _previous, next) {
    Reflect.set(node.props, name, next);
  },
};
const treeRenderer = vue.createRenderer(treeOperations);

/** @param {string} name */
const libraryComponent = (name) =>
  vue.defineComponent({
    name,
    inheritAttrs: false,
    setup:
      (_props, { attrs, slots }) =>
      () =>
        vue.h(
          name,
          attrs,
          Object.values(slots).flatMap(
            (slot) => slot?.({ id: "field", item: {} }) ?? [],
          ),
        ),
  });

/**
 * @param {MountedNode} node
 * @returns {MountedNode[]}
 */
const nodesOf = (node) => [node, ...node.children.flatMap(nodesOf)];

/** Unmounts the page `browserMount` showed last: a browser shows one at a time. */
let unmountShown = () => {};

/**
 * Mounts a component in a browser's runtime without a DOM, on the page `url`,
 * answering each backend request with `respond`. `library` names the DMS and
 * Nuxt UI components it renders.
 *
 * @param {import("vue").Component} component
 * @param {{ respond: Respond, url: string, library: string[], t: (key: string) => string }} options
 */
export function browserMount(component, { respond, url, library, t }) {
  unmountShown();
  backend = respond;
  reads.length = 0;
  history.page.url = url;
  history.visits.length = 0;
  globalThis.__VITE_ENV__ = { SSR: false };
  const app = treeRenderer.createApp(component);
  engine.provideDmsFrontendRuntime(
    app,
    engine.createDmsFrontendRuntime(undefined, undefined, false),
  );
  app.config.globalProperties.$t = t;
  app.config.warnHandler = () => {};
  for (const name of library) app.component(name, libraryComponent(name));
  const root = mountedNode("#root");
  app.mount(root);
  unmountShown = () => app.unmount();
  /**
   * The props of each node of a type, in the order of the page.
   *
   * @param {string[]} types
   */
  const propsOf = (...types) =>
    nodesOf(root)
      .filter((node) => types.includes(node.type))
      .map((node) => node.props);
  return {
    propsOf,
    /** @param {string} label */
    button: (label) =>
      propsOf("UButton").find((props) => props.label === label),
  };
}

export { vue };
