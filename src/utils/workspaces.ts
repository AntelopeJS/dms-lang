import { ownValue } from "./own-value";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { resolve, sep } from "node:path";
import { createMemo, filesStamp } from "./cache";
import { getTranslationConfig } from "./config";
import { check, fail } from "./errors";
import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
  readJson,
  readJsonForWrite,
  writeJson,
} from "./json";
import type { KeyStore } from "./keys";
import {
  findLocale,
  LOCALE_CODE_RE,
  languageOf,
  normalizeLocaleCode,
} from "./locale-codes";
import type { LocaleMessages } from "./tree";
import { isString } from "./guards";

export interface WorkspaceLocale {
  code: string;
  name?: string;
  flag?: string;
}

export const WORKSPACE_TYPES = ["dms", "website", "mobile", "other"] as const;
type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

/** Whether a value is one of the workspace types. */
function isWorkspaceType(value: unknown): value is WorkspaceType {
  return WORKSPACE_TYPES.some((type) => type === value);
}

export interface WorkspaceDetails {
  description?: string;
  type?: WorkspaceType;
}

/** Hash of the base text each translation was written against, per locale then key (outdated detection). */
export type TranslationSources = Record<string, Record<string, string>>;

export interface WorkspaceManifest extends WorkspaceDetails {
  defaultLocale: string;
  locales: WorkspaceLocale[];
  sources?: TranslationSources;
}

type UntrackedManifest = Omit<WorkspaceManifest, "sources">;

export const DEFAULT_WORKSPACE = "default";
export const MODULES_WORKSPACE = "modules";

export type WorkspaceKind = "default" | "modules" | "added";

const RESERVED_KINDS = new Map<string, WorkspaceKind>([
  [DEFAULT_WORKSPACE, "default"],
  [MODULES_WORKSPACE, "modules"],
]);

export function workspaceKind(workspace: string): WorkspaceKind {
  return RESERVED_KINDS.get(workspace) ?? "added";
}

export interface WorkspaceSummary extends WorkspaceDetails {
  id: string;
  kind: WorkspaceKind;
  editable: boolean;
  defaultLocale: string;
  locales: WorkspaceLocale[];
}

const MANIFEST_FILE = ".workspace.json";
const JSON_EXTENSION = ".json";
const WORKSPACE_ID_RE = /^[a-z0-9][\w-]{0,63}$/;
const RESERVED_IDS = new Set([DEFAULT_WORKSPACE, MODULES_WORKSPACE]);

export function assertEditable(): void {
  check(getTranslationConfig().editable, "read_only");
}

/** A workspace id, lower-cased: ids are case-insensitive. */
export function normalizeWorkspaceId(id = ""): string {
  return id.trim().toLowerCase();
}

function validateWorkspaceId(id: string): string {
  const normalized = normalizeWorkspaceId(id);
  check(WORKSPACE_ID_RE.test(normalized), "invalid_workspace_id", { id });
  return normalized;
}

function getWorkspacesDir(): string {
  const dir = getTranslationConfig().workspacesDir;
  if (!dir) fail("server_error", {}, "not_configured");
  return resolve(dir);
}

function folderNames(): string[] {
  const root = getWorkspacesDir();
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/** The folder of each workspace by lower-cased id; a folder whose name differs only by case from another is ignored. */
function workspaceFolders(): Map<string, string> {
  const folders = new Map<string, string>();
  for (const name of folderNames()) {
    const id = name.toLowerCase();
    if (!WORKSPACE_ID_RE.test(id) || RESERVED_IDS.has(id) || folders.has(id))
      continue;
    folders.set(id, name);
  }
  return folders;
}

function insideRoot(name: string): string {
  const root = getWorkspacesDir();
  const dir = resolve(root, name);
  check(dir.startsWith(root + sep), "invalid_workspace_id", { id: name });
  return dir;
}

interface NewWorkspaceFolder {
  id: string;
  dir: string;
}

function newWorkspaceDir(id: string): NewWorkspaceFolder {
  const normalized = validateWorkspaceId(id);
  check(!RESERVED_IDS.has(normalized), "reserved_workspace", {
    id: normalized,
  });
  check(!workspaceFolders().has(normalized), "workspace_exists", {
    id: normalized,
  });
  return { id: normalized, dir: insideRoot(normalized) };
}

/** Whether an added workspace exists (case-insensitive). */
export function hasWorkspace(id: string): boolean {
  return workspaceFolders().has(normalizeWorkspaceId(id));
}

/** The id of a workspace that can be created, normalized; 400 or 409 otherwise, nothing written. */
export function checkNewWorkspace(id: string): string {
  return newWorkspaceDir(id).id;
}

/** The normalized id of an existing added workspace; 404 otherwise, nothing written. */
export function checkWorkspace(id: string): string {
  workspaceDir(id);
  return normalizeWorkspaceId(id);
}

/** {@link checkWorkspace} for a write to the manifest: 500 when it is not valid JSON, nothing written. */
export function checkManifest(id: string): string {
  manifestForWrite(workspaceDir(id));
  return normalizeWorkspaceId(id);
}

/** The folder of an existing added workspace; 403 for the project files and the modules, else 404 without any disk path. */
function workspaceDir(id: string): string {
  const normalized = normalizeWorkspaceId(id);
  if (RESERVED_IDS.has(normalized))
    fail("read_only", { id: normalized }, "added_only");
  const folder = workspaceFolders().get(normalized);
  if (folder === undefined) fail("unknown_workspace", { id });
  return insideRoot(folder);
}

function manifestPath(dir: string): string {
  return resolve(dir, MANIFEST_FILE);
}

function localeCodesOf(dir: string): string[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith(JSON_EXTENSION) && !file.startsWith("."))
    .map((file) => file.slice(0, -JSON_EXTENSION.length))
    .filter((code) => LOCALE_CODE_RE.test(code));
}

interface StoredDetails {
  description?: JsonValue;
  type?: JsonValue;
}

function storedDetails(stored: StoredDetails): WorkspaceDetails {
  const details: WorkspaceDetails = {};
  if (isString(stored.description) && stored.description !== "")
    details.description = stored.description;
  if (isWorkspaceType(stored.type)) details.type = stored.type;
  return details;
}

type JsonReader = typeof readJson;

/** A stored language entry, kept as it is when its code, name and flag are texts. */
function storedLocale(entry: JsonValue): WorkspaceLocale | undefined {
  if (!isJsonObject(entry)) return undefined;
  const { code, name, flag } = entry;
  const isText = (field: JsonValue | undefined) =>
    field === undefined || isString(field);
  if (!isString(code) || !isText(name) || !isText(flag)) return undefined;
  return { ...entry, code };
}

function isTextTable(table: JsonObject): table is Record<string, string> {
  return Object.values(table).every(isString);
}

function storedHashes(table: JsonObject): Record<string, string> {
  if (isTextTable(table)) return table;
  return Object.fromEntries(
    Object.entries(table).filter((entry): entry is [string, string] =>
      isString(entry[1]),
    ),
  );
}

/** The base-text hashes a stored manifest holds, per locale then key; values that are not texts are left out. */
function storedSources(sources: JsonObject): TranslationSources {
  return Object.fromEntries(
    Object.entries(sources).flatMap(
      ([locale, table]): [string, Record<string, string>][] =>
        isJsonObject(table) ? [[locale, storedHashes(table)]] : [],
    ),
  );
}

function untrackedManifest(dir: string, stored: JsonObject): UntrackedManifest {
  const storedLocales = Array.isArray(stored.locales) ? stored.locales : [];
  const byCode = new Map(
    storedLocales.flatMap((entry): [string, WorkspaceLocale][] => {
      const locale = storedLocale(entry);
      return locale === undefined ? [] : [[locale.code, locale]];
    }),
  );
  const locales = localeCodesOf(dir).map(
    (code) => byCode.get(code) ?? { code },
  );
  const defaultLocale =
    isString(stored.defaultLocale) &&
    locales.some((l) => l.code === stored.defaultLocale)
      ? stored.defaultLocale
      : (locales[0]?.code ?? "");
  return { defaultLocale, locales, ...storedDetails(stored) };
}

function readManifestAt(
  dir: string,
  read: JsonReader = readJson,
): WorkspaceManifest {
  const stored = read(manifestPath(dir));
  const manifest: WorkspaceManifest = untrackedManifest(dir, stored);
  if (isJsonObject(stored.sources))
    manifest.sources = storedSources(stored.sources);
  return manifest;
}

const memoizeManifest = createMemo<WorkspaceManifest>();

/**
 * The manifest of a workspace, kept until it or the list of language files
 * changes. Shared: callers must not change it.
 */
function readKeptManifestAt(dir: string): WorkspaceManifest {
  const stamp = JSON.stringify([
    filesStamp([manifestPath(dir)]),
    localeCodesOf(dir),
  ]);
  return memoizeManifest(dir, stamp, () => readManifestAt(dir));
}

/**
 * The manifest of a workspace about to be rewritten: a manifest that is not
 * valid JSON stops the write instead of losing its details, base and sources.
 */
function manifestForWrite(dir: string): WorkspaceManifest {
  return readManifestAt(dir, (path) =>
    readJsonForWrite(path, "corrupt_manifest"),
  );
}

function writeManifestAt(dir: string, manifest: WorkspaceManifest): void {
  writeJson(manifestPath(dir), manifest);
}

/** Reads and changes the manifest of a workspace, and writes it back when `change` answers that it changed it. */
export function updateManifest(
  id: string,
  change: (manifest: WorkspaceManifest) => boolean,
): WorkspaceManifest {
  const dir = workspaceDir(id);
  const manifest = manifestForWrite(dir);
  if (change(manifest)) writeManifestAt(dir, manifest);
  return manifest;
}

function summaryOf(id: string, manifest: UntrackedManifest): WorkspaceSummary {
  const { defaultLocale, locales, description, type } = manifest;
  return {
    id,
    kind: "added",
    editable: getTranslationConfig().editable,
    defaultLocale,
    locales,
    ...storedDetails({ description, type }),
  };
}

export function listWorkspaces(): WorkspaceSummary[] {
  return [...workspaceFolders().entries()].map(([id, folder]) =>
    summaryOf(id, readKeptManifestAt(insideRoot(folder))),
  );
}

export function getWorkspaceSummary(id: string): WorkspaceSummary {
  return summaryOf(
    normalizeWorkspaceId(id),
    readKeptManifestAt(workspaceDir(id)),
  );
}

/** The manifest of an added workspace. Shared until it changes: callers must not change it. */
export function getWorkspaceManifest(id: string): WorkspaceManifest {
  return readKeptManifestAt(workspaceDir(id));
}

function localeFile(dir: string, code: string): string {
  return resolve(dir, `${code}${JSON_EXTENSION}`);
}

const memoizeLocale = createMemo<JsonObject>();

/** What a language file holds, kept until it changes. Shared: callers must not change it. */
function readLocaleAt(dir: string, code: string): JsonObject {
  const path = localeFile(dir, code);
  return memoizeLocale(path, filesStamp([path]), () => readJson(path));
}

function readMessagesAt(dir: string, codes: string[]): LocaleMessages {
  return Object.fromEntries(
    codes.map((code): [string, JsonObject] => [code, readLocaleAt(dir, code)]),
  );
}

function codesOf(manifest: UntrackedManifest): string[] {
  return manifest.locales.map((locale) => locale.code);
}

export function loadWorkspaceMessages(id: string): LocaleMessages {
  const dir = workspaceDir(id);
  return readMessagesAt(dir, codesOf(readKeptManifestAt(dir)));
}

/** The files an added workspace is read from: its manifest and its language files. */
export function workspaceFiles(id: string): string[] {
  const dir = workspaceDir(id);
  return [
    manifestPath(dir),
    ...localeCodesOf(dir).map((code) => localeFile(dir, code)),
  ];
}

export interface ServedLocale {
  code: string;
  /** Shared until the file changes: callers must not change it. */
  messages: JsonObject;
}

/**
 * The messages of a locale of an added workspace for the public endpoint: the exact code
 * (case-insensitive, canonical), else the language alone (`fr-FR` → `fr`). `null` when neither exists.
 */
export function readWorkspaceLocale(
  id: string,
  code: string,
): ServedLocale | null {
  const folder = workspaceFolders().get(normalizeWorkspaceId(id));
  if (folder === undefined) return null;
  const dir = insideRoot(folder);
  const codes = localeCodesOf(dir);
  const served = findLocale(codes, code) ?? findLocale(codes, languageOf(code));
  if (served === undefined) return null;
  return { code: served, messages: readLocaleAt(dir, served) };
}

/** The description and type a request sends: `null` or an empty value clears them. */
export interface DetailsInput {
  description?: string | null;
  type?: WorkspaceType | "" | null;
}

function cleanDescription(description?: string | null): string | undefined {
  return description?.trim() || undefined;
}

function cleanType(
  type?: WorkspaceType | "" | null,
): WorkspaceType | undefined {
  return type || undefined;
}

/** The description and type of a validated request; empty fields are left out. */
function cleanDetails(input: DetailsInput): WorkspaceDetails {
  return storedDetails({
    description: cleanDescription(input.description),
    type: cleanType(input.type),
  });
}

/** A language entry as stored: its canonical code, its name and flag when not empty. */
export function validateLocaleEntry(locale: WorkspaceLocale): WorkspaceLocale {
  const { code, name, flag } = locale;
  const entry: WorkspaceLocale = { code: normalizeLocaleCode(code) };
  if (isString(name) && name.trim() !== "") entry.name = name.trim();
  if (isString(flag) && flag.trim() !== "") entry.flag = flag.trim();
  return entry;
}

export interface WorkspaceSeed extends DetailsInput {
  defaultLocale: string;
  locales: WorkspaceLocale[];
  messages: LocaleMessages;
}

/** Writes a new workspace folder from validated content. */
export function writeNewWorkspace(rawId: string, seed: WorkspaceSeed): string {
  const { id, dir } = newWorkspaceDir(rawId);
  mkdirSync(dir, { recursive: true });
  writeManifestAt(dir, {
    defaultLocale: seed.defaultLocale,
    locales: seed.locales,
    ...cleanDetails(seed),
  });
  for (const locale of seed.locales) {
    writeJson(
      localeFile(dir, locale.code),
      ownValue(seed.messages, locale.code) ?? {},
    );
  }
  return id;
}

export function createWorkspace(
  id: string,
  locale: WorkspaceLocale,
  details: DetailsInput = {},
): string {
  const entry = validateLocaleEntry(locale);
  return writeNewWorkspace(id, {
    ...details,
    defaultLocale: entry.code,
    locales: [entry],
    messages: {},
  });
}

export function updateWorkspaceDetails(
  id: string,
  details: DetailsInput,
): WorkspaceSummary {
  const manifest = updateManifest(id, (current) => {
    if ("description" in details)
      current.description = cleanDescription(details.description);
    if ("type" in details) current.type = cleanType(details.type);
    return true;
  });
  return summaryOf(normalizeWorkspaceId(id), manifest);
}

export function renameWorkspace(id: string, newId: string): string {
  const from = workspaceDir(id);
  const target = newWorkspaceDir(newId);
  renameSync(from, target.dir);
  return target.id;
}

export function deleteWorkspace(id: string): void {
  rmSync(workspaceDir(id), { recursive: true, force: true });
}

export interface AddedLocale {
  code: string;
  sameLanguage: string[];
}

interface LocaleAddition {
  dir: string;
  manifest: WorkspaceManifest;
  entry: WorkspaceLocale;
  added: AddedLocale;
}

function planAddLocale(id: string, locale: WorkspaceLocale): LocaleAddition {
  const entry = validateLocaleEntry(locale);
  const dir = workspaceDir(id);
  const manifest = manifestForWrite(dir);
  const codes = manifest.locales.map((l) => l.code);
  const existing = findLocale(codes, entry.code);
  check(existing === undefined, "locale_exists", {
    locale: existing ?? entry.code,
  });
  const language = languageOf(entry.code);
  return {
    dir,
    manifest,
    entry,
    added: {
      code: entry.code,
      sameLanguage: codes.filter((code) => languageOf(code) === language),
    },
  };
}

/** What {@link addLocale} would answer, with every refusal it makes, writing nothing. */
export function checkAddLocale(
  id: string,
  locale: WorkspaceLocale,
): AddedLocale {
  return planAddLocale(id, locale).added;
}

export function addLocale(id: string, locale: WorkspaceLocale): AddedLocale {
  const { dir, manifest, entry, added } = planAddLocale(id, locale);
  writeJson(localeFile(dir, entry.code), {});
  manifest.locales.push(entry);
  if (!manifest.defaultLocale) manifest.defaultLocale = entry.code;
  writeManifestAt(dir, manifest);
  return added;
}

/** The stored code of a locale of a workspace, matched on its canonical form; 404 when absent. */
function workspaceLocaleCode(
  manifest: WorkspaceManifest,
  code: string,
): string {
  const codes = manifest.locales.map((locale) => locale.code);
  const found = findLocale(codes, code);
  if (found === undefined) fail("unknown_locale", { locale: code });
  return found;
}

/** The stored code {@link removeLocale} would remove, with every refusal it makes, writing nothing. */
export function checkRemoveLocale(id: string, code: string): string {
  const manifest = manifestForWrite(workspaceDir(id));
  const stored = workspaceLocaleCode(manifest, code);
  check(stored !== manifest.defaultLocale, "base_locale", { locale: stored });
  return stored;
}

export function removeLocale(id: string, code: string): void {
  const dir = workspaceDir(id);
  const manifest = manifestForWrite(dir);
  const stored = checkRemoveLocale(id, code);
  const filePath = localeFile(dir, stored);
  if (existsSync(filePath)) unlinkSync(filePath);
  manifest.locales = manifest.locales.filter((l) => l.code !== stored);
  if (manifest.sources) delete manifest.sources[stored];
  writeManifestAt(dir, manifest);
}

/** The base language of a workspace, and the stored code `code` names in it; 404 when it has no such language. */
export interface BaseLocaleChoice {
  stored: string;
  previous: string;
}

export function checkBaseLocale(id: string, code: string): BaseLocaleChoice {
  const manifest = manifestForWrite(workspaceDir(id));
  return {
    stored: workspaceLocaleCode(manifest, code),
    previous: manifest.defaultLocale,
  };
}

export function setWorkspaceDefaultLocale(id: string, code: string): string {
  const dir = workspaceDir(id);
  const manifest = manifestForWrite(dir);
  const stored = workspaceLocaleCode(manifest, code);
  if (stored !== manifest.defaultLocale) {
    manifest.defaultLocale = stored;
    delete manifest.sources;
  }
  writeManifestAt(dir, manifest);
  return stored;
}

/**
 * The key store of an added workspace: one file per locale, no read-only layer.
 * A write ends in the manifest, so one that is not valid JSON refuses the store
 * before any language file changes.
 */
export function workspaceKeyStore(id: string): KeyStore {
  const dir = workspaceDir(id);
  const manifest = manifestForWrite(dir);
  const locales = codesOf(manifest);
  return {
    locales,
    baseLocale: manifest.defaultLocale,
    messages: readMessagesAt(dir, locales),
    reference: {},
    load: (code) => readJsonForWrite(localeFile(dir, code)),
    fileOf: (code) => () => localeFile(dir, code),
    save: (code, data) => writeJson(localeFile(dir, code), data),
  };
}
