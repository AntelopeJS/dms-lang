import { resolveWorkspaceId } from "../utils/catalog";
import { type PreparedImport, prepareImport } from "../utils/export";
import {
  validateLocaleEntry,
  type WorkspaceLocale,
} from "../utils/locale-codes";
import {
  type AddedLocale,
  addLocale,
  assertEditable,
  checkAddLocale,
  checkBaseLocale,
  checkNewWorkspace,
  checkRemoveLocale,
  checkWorkspace,
  createWorkspace,
  deleteWorkspace,
  type DetailsInput,
  getWorkspaceSummary,
  removeLocale,
  renameWorkspace,
  setWorkspaceDefaultLocale,
  updateWorkspaceDetails,
  type WorkspaceSummary,
  writeNewWorkspace,
} from "../utils/workspaces";
import type { ImportInput } from "../validation/workspace.schema";
import {
  countsBeforeWrite,
  recordChange,
  type WriteOptions,
  type Writer,
} from "./writer";

export interface CreateWorkspaceRequest {
  id: string;
  locale: WorkspaceLocale;
  details?: DetailsInput;
}

export interface CreatedWorkspace {
  workspace: string;
  baseLocale: string;
}

/** Creates an added workspace; answers its id and base language. */
export function createWorkspaceService(
  request: CreateWorkspaceRequest,
  writer: Writer,
  options: WriteOptions = {},
): CreatedWorkspace {
  assertEditable();
  const baseLocale = validateLocaleEntry(request.locale).code;
  if (options.dryRun)
    return { workspace: checkNewWorkspace(request.id), baseLocale };
  const workspace = createWorkspace(
    request.id,
    request.locale,
    request.details,
  );
  recordChange(writer, workspace, "workspace-created", {
    locales: [baseLocale],
  });
  return { workspace, baseLocale };
}

/** Changes the description and type of an added workspace: an absent field is kept, an empty one cleared. */
export function updateWorkspaceService(
  request: { id: string; details: DetailsInput },
  writer: Writer,
  options: WriteOptions = {},
): WorkspaceSummary {
  assertEditable();
  const summary = updateWorkspaceDetails(
    request.id,
    request.details,
    options.dryRun,
  );
  if (!options.dryRun) recordChange(writer, summary.id, "workspace-updated");
  return summary;
}

export interface RenamedWorkspace {
  workspace: string;
  previousWorkspace: string;
}

/** Renames an added workspace; answers the new id and the previous one. */
export function renameWorkspaceService(
  request: { id: string; newId: string },
  writer: Writer,
  options: WriteOptions = {},
): RenamedWorkspace {
  assertEditable();
  const previousWorkspace = checkWorkspace(request.id);
  if (options.dryRun)
    return { workspace: checkNewWorkspace(request.newId), previousWorkspace };
  const workspace = renameWorkspace(request.id, request.newId);
  recordChange(writer, workspace, "workspace-renamed", { previousWorkspace });
  return { workspace, previousWorkspace };
}

/** Deletes an added workspace with its files; answers its id. */
export function deleteWorkspaceService(
  request: { id: string },
  writer: Writer,
  options: WriteOptions = {},
): string {
  assertEditable();
  const id = checkWorkspace(request.id);
  if (options.dryRun) return id;
  const locales = getWorkspaceSummary(id).locales.map((locale) => locale.code);
  deleteWorkspace(id);
  recordChange(writer, id, "workspace-deleted", { locales });
  return id;
}

/** Creates an added workspace from a backup; answers what it holds. */
export function importWorkspaceService(
  backup: ImportInput,
  writer: Writer,
  options: WriteOptions = {},
): PreparedImport {
  assertEditable();
  const prepared = prepareImport(backup);
  if (options.dryRun) return prepared;
  const id = writeNewWorkspace(prepared.id, prepared.seed);
  recordChange(writer, id, "workspace-imported", {
    locales: prepared.seed.locales.map((locale) => locale.code),
  });
  return { ...prepared, id };
}

export interface LanguageRequest {
  workspace: string;
  code: string;
}

export function addLanguageService(
  request: { workspace: string; locale: WorkspaceLocale },
  writer: Writer,
  options: WriteOptions = {},
): AddedLocale & { workspace: string } {
  assertEditable();
  const id = resolveWorkspaceId(request.workspace);
  if (options.dryRun)
    return { ...checkAddLocale(id, request.locale), workspace: id };
  const added = addLocale(id, request.locale);
  recordChange(writer, id, "language-added", { locales: [added.code] });
  return { ...added, workspace: id };
}

export function removeLanguageService(
  request: LanguageRequest,
  writer: Writer,
  options: WriteOptions = {},
): LanguageRequest {
  assertEditable();
  const id = resolveWorkspaceId(request.workspace);
  const code = checkRemoveLocale(id, request.code);
  if (options.dryRun) return { workspace: id, code };
  const before = countsBeforeWrite(id, options);
  removeLocale(id, code);
  recordChange(writer, id, "language-removed", { locales: [code] }, before);
  return { workspace: id, code };
}

export interface BaseLanguageChange {
  workspace: string;
  baseLocale: string;
  previousBaseLocale: string;
}

export function setBaseLanguageService(
  request: LanguageRequest,
  writer: Writer,
  options: WriteOptions = {},
): BaseLanguageChange {
  assertEditable();
  const id = resolveWorkspaceId(request.workspace);
  const { stored, previous } = checkBaseLocale(id, request.code);
  const result = {
    workspace: id,
    baseLocale: stored,
    previousBaseLocale: previous,
  };
  if (options.dryRun) return result;
  setWorkspaceDefaultLocale(id, stored);
  recordChange(writer, id, "base-language-changed");
  return result;
}
