import { ownValue } from "./own-value";
import {
  FrontendModulesChanged,
  GetFrontendModules,
  type FrontendModuleMetadata,
} from "@antelopejs/interface-dms/page";
import { createMemo, filesStamp, settledStamp } from "./cache";
import { discoverLocaleRegistry, watchedFolders } from "./locale-discovery";
import { type JsonValue, nodeKindAt, readJson } from "./json";
import { deepMerge, getValueAtPath, type LocaleMessages } from "./tree";
import { writeTargetOf } from "./write-target";

export type OriginFilter = "own" | "external";

interface RegistryEntry {
  path: string;
  origin: OriginFilter;
}

export type I18nRegistry = Record<string, RegistryEntry[]>;

let modules: FrontendModuleMetadata[] = [];
let modulesStamp = "";
let directories: string[] = [];
let directoriesStamp: string | null = null;
let registry: I18nRegistry = {};
const memoizeMessages = createMemo<LocaleMessages>();
const registryListeners = new Set<() => void>();

/** Calls `listener` whenever the list of frontend modules changed; answers how to stop. */
export function onRegistryChanged(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

/** The names of the frontend modules whose language files are listed. */
export function frontendModuleNames(): string[] {
  return modules.map((module) => module.name);
}

function onModulesChanged(): void {
  void refreshModules();
}

/**
 * Lists the language files of the frontend modules and keeps following them:
 * the list of modules is read again whenever the DMS says it changed
 * (`FrontendModulesChanged`), and their files are listed again whenever one
 * of their locales folders changes, so a module registered late or a
 * language file added by hand shows up without a restart. It follows the
 * DMS's changes before its first read, so a module registering in between is
 * not missed.
 */
export async function initializeLocaleRegistry(): Promise<void> {
  FrontendModulesChanged.register(onModulesChanged);
  await refreshModules();
}

/** Stops following the list of frontend modules (the module stops). */
export function stopLocaleRegistry(): void {
  FrontendModulesChanged.unregister(onModulesChanged);
}

/** What of a frontend module its language files depend on. */
function moduleStamp(module: FrontendModuleMetadata): string {
  const isOwn = module.options?.dmsI18nAppLayer === true;
  return JSON.stringify([module.name, module.sourcePath, isOwn]);
}

/**
 * Reads the list of frontend modules again, and lists their files again when
 * it changed. When the DMS cannot answer, as it goes down or restarts, the
 * modules known so far are kept.
 */
async function refreshModules(): Promise<void> {
  let next: FrontendModuleMetadata[];
  try {
    next = await GetFrontendModules();
  } catch {
    return;
  }
  const stamp = next.map(moduleStamp).join("\n");
  if (stamp === modulesStamp) return;
  modules = next;
  modulesStamp = stamp;
  scanRegistry();
  for (const listener of registryListeners) listener();
}

function scanRegistry(): void {
  directories = watchedFolders(modules);
  directoriesStamp = settledStamp(directories);
  registry = discoverLocaleRegistry(modules);
}

function currentRegistry(): I18nRegistry {
  if (directoriesStamp === null || filesStamp(directories) !== directoriesStamp)
    scanRegistry();
  return registry;
}

function stampOf(entries: RegistryEntry[]): string {
  const files = entries.map((entry) => entry.path);
  return JSON.stringify([modulesStamp, filesStamp(files)]);
}

/** Tracks file contents and module metadata, including origin changes at unchanged paths. */
export function registryStamp(): string {
  return stampOf(Object.values(currentRegistry()).flat());
}

/** The messages of one origin, merged per language; refreshed when its files or the modules change. */
export function loadMessages(origin: OriginFilter): LocaleMessages {
  const files = Object.values(currentRegistry())
    .flat()
    .filter((entry) => entry.origin === origin);
  return memoizeMessages(`messages:${origin}`, stampOf(files), () =>
    readMessages(origin),
  );
}

function readMessages(origin: OriginFilter): LocaleMessages {
  const localeMessages: LocaleMessages = {};
  for (const [localeCode, entries] of Object.entries(currentRegistry())) {
    const files = entries.filter((e) => e.origin === origin);
    if (files.length === 0) continue;
    localeMessages[localeCode] = {};
    for (const { path } of files) {
      localeMessages[localeCode] = deepMerge(
        localeMessages[localeCode],
        readJson(path),
      );
    }
  }

  return localeMessages;
}

export function getLocaleCodes(origin: OriginFilter): string[] {
  return Object.entries(currentRegistry())
    .filter(([, entries]) => entries.some((e) => e.origin === origin))
    .map(([code]) => code);
}

/**
 * Picks the project file each key of a locale is written to (see
 * {@link writeTargetOf}): the one defining it, else the one holding its
 * longest namespace, else the `app-<xx-XX>.json` file; null when the project has no
 * file for the locale. The files are read once, at the call.
 */
export function ownWriteTargets(
  localeCode: string,
): (segments: string[]) => string | null {
  const files = (ownValue(currentRegistry(), localeCode) ?? [])
    .filter((e) => e.origin === "own")
    .map(({ path }) => ({ path, data: readJson(path) }));
  return (segments) => writeTargetOf(files, segments) ?? null;
}

/** What the project files of a locale that define the key at `segments` hold there, the value that shows last. */
function ownDefinitions(localeCode: string, segments: string[]): JsonValue[] {
  return (ownValue(currentRegistry(), localeCode) ?? [])
    .filter((e) => e.origin === "own")
    .map(({ path }) => readJson(path))
    .filter((data) => nodeKindAt(data, segments) === "leaf")
    .flatMap((data) => getValueAtPath(data, segments.join(".")) ?? null);
}

/** The value another project file shows for a key once the file it is written to loses it; undefined when none does. */
export function uncoveredValue(
  localeCode: string,
  segments: string[],
): JsonValue | undefined {
  return ownDefinitions(localeCode, segments).at(-2);
}
