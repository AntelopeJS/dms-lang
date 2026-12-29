import type {
  CustomButton,
  CustomButtonAvailability,
} from "@antelopejs/interface-dms/base/types/custom-button";
import type { Action } from "@antelopejs/interface-dms/component";
import { PAGE_ACTION_QUERY, PAGE_ACTIONS } from "./page-actions";
import { workspaceSummary } from "../utils/catalog";
import { getTranslationConfig } from "../utils/config";
import { LANG_API, PAGES_URL } from "../utils/constants";
import { findLocale } from "../utils/locale-codes";
import type { WorkspaceSummary } from "../utils/workspaces";

const HIDDEN = { hidden: true } as const;

const WORKSPACE_QUERY = "workspace={{query.workspace}}";

/** The matrix filters a link to the matrix keeps, each left out when the page has none. */
const MATRIX_FILTERS =
  "filter={{query.filter}}&missingIn={{query.missingIn}}&namespace={{query.namespace}}&q={{query.q}}";

function serverReadOnly(): boolean {
  return !getTranslationConfig().editable;
}

/** Hides a button while the workspace of the page URL refuses its write. */
function workspaceAvailability(
  allows: (workspace: WorkspaceSummary) => boolean,
): CustomButtonAvailability {
  return ({ query }) => {
    const workspace = workspaceSummary(query?.workspace);
    return workspace && allows(workspace) ? undefined : HIDDEN;
  };
}

function pageUrl(page: string, query: string): string {
  return `${PAGES_URL}/${page}?${query}`;
}

function pageActionQuery(action: string): string {
  return `${PAGE_ACTION_QUERY}=${action}`;
}

/** Opens the "add language" dialog of the overview, on the workspace of the URL. */
export function addLanguageButton(manageLanguages: Action): CustomButton {
  return {
    id: "add-language",
    label: "$dms_lang.languages.add",
    icon: "i-ph-plus",
    target: {
      type: "page",
      url: pageUrl(
        "overview",
        `${WORKSPACE_QUERY}&${pageActionQuery(PAGE_ACTIONS.addLanguage)}`,
      ),
    },
    permission: manageLanguages,
    availability: workspaceAvailability(
      (workspace) => workspace.editable && workspace.kind === "added",
    ),
  };
}

/** Opens the "add key" dialog of the matrix, its filters kept. */
export function addKeyButton(manageKeys: Action): CustomButton {
  return {
    id: "add-key",
    label: "$dms_lang.key_add.title",
    icon: "i-ph-plus",
    color: "primary",
    target: {
      type: "page",
      url: pageUrl(
        "translations",
        `${WORKSPACE_QUERY}&${MATRIX_FILTERS}&${pageActionQuery(PAGE_ACTIONS.addKey)}`,
      ),
    },
    permission: manageKeys,
    availability: workspaceAvailability((workspace) => workspace.editable),
  };
}

/** Opens the "new workspace" dialog of the workspaces page. */
export function newWorkspaceButton(createWorkspace: Action): CustomButton {
  return {
    id: "new-workspace",
    label: "$dms_lang.workspaces.new",
    icon: "i-ph-plus",
    color: "primary",
    target: {
      type: "page",
      url: pageUrl(
        "workspaces",
        `${WORKSPACE_QUERY}&${pageActionQuery(PAGE_ACTIONS.newWorkspace)}`,
      ),
    },
    permission: createWorkspace,
    availability: () => (serverReadOnly() ? HIDDEN : undefined),
  };
}

/** The overview of the workspace of the URL. */
export const OPEN_OVERVIEW_BUTTON: CustomButton = {
  id: "open-overview",
  label: "$dms_lang.workspace.open_overview",
  icon: "i-ph-gauge",
  target: { type: "page", url: pageUrl("overview", WORKSPACE_QUERY) },
};

/** The URL language (`?locale=`) in the workspace of the URL, and whether it is the base. */
function queryLocale(
  query: Record<string, string> | undefined,
): { code: string; isBase: boolean } | undefined {
  const workspace = workspaceSummary(query?.workspace);
  if (!workspace || !query?.locale) return undefined;
  const code = findLocale(
    workspace.locales.map((locale) => locale.code),
    query.locale,
  );
  if (code === undefined) return undefined;
  return {
    code,
    isBase: findLocale([workspace.defaultLocale], code) !== undefined,
  };
}

function isTranslationLocale(
  query: Record<string, string> | undefined,
): boolean {
  const locale = queryLocale(query);
  return locale !== undefined && !locale.isBase;
}

const MATRIX_BUTTON = {
  label: "$dms_lang.queue.open_matrix",
  icon: "i-ph-table",
} as const;

/** The matrix on the keys the translation language of the URL is missing, in its namespace. */
export const OPEN_MISSING_IN_MATRIX_BUTTON: CustomButton = {
  ...MATRIX_BUTTON,
  id: "open-missing-in-matrix",
  target: {
    type: "page",
    url: pageUrl(
      "translations",
      `${WORKSPACE_QUERY}&filter=missing&missingIn={{query.locale}}&namespace={{query.namespace}}`,
    ),
  },
  availability: ({ query }) =>
    isTranslationLocale(query) ? undefined : HIDDEN,
};

/** The matrix unfiltered, in the namespace of the URL, while the page shows no translation language (the base). */
export const OPEN_MATRIX_BUTTON: CustomButton = {
  ...MATRIX_BUTTON,
  id: "open-matrix",
  target: {
    type: "page",
    url: pageUrl(
      "translations",
      `${WORKSPACE_QUERY}&namespace={{query.namespace}}`,
    ),
  },
  availability: ({ query }) =>
    isTranslationLocale(query) ? HIDDEN : undefined,
};

/** The language file of the URL's language, as the workspace serves it. */
export const DOWNLOAD_LANGUAGE_BUTTON: CustomButton = {
  id: "download-language",
  label: "$dms_lang.queue.download",
  icon: "i-ph-download-simple",
  target: {
    type: "download",
    url: `${LANG_API}/export?${WORKSPACE_QUERY}&locale={{query.locale}}`,
    filename: "{{query.locale}}.json",
  },
  availability: ({ query }) => (queryLocale(query) ? undefined : HIDDEN),
};
