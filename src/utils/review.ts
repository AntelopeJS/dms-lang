import { ownValue } from "./own-value";
import { createHash } from "node:crypto";
import type { KeyChange, KeyStore } from "./keys";
import { getValueAtPath, isMissing, type LocaleMessages } from "./tree";
import {
  type TranslationSources,
  updateManifest,
  type WorkspaceManifest,
} from "./workspaces";
import { isString } from "./guards";

const HASH_LENGTH = 12;

/** A short fingerprint of a base text. */
function fingerprint(text: string): string {
  return createHash("sha1").update(text).digest("hex").slice(0, HASH_LENGTH);
}

function baseText(
  messages: LocaleMessages,
  base: string,
  path: string,
): string | undefined {
  const value = getValueAtPath(ownValue(messages, base), path);
  return isString(value) && !isMissing(value) ? value : undefined;
}

/** Records the texts of a change, and answers whether that changed `sources`. */
function recordTexts(
  sources: TranslationSources,
  base: string,
  change: KeyChange,
): boolean {
  const source = baseText(change.messages, base, change.path);
  const current = source === undefined ? undefined : fingerprint(source);
  let isChanged = false;
  for (const [locale, text] of Object.entries(change.texts ?? {})) {
    if (locale === base) continue;
    const hash = text === null ? undefined : current;
    const records = sources[locale];
    if (records && ownValue(records, change.path) === hash) continue;
    isChanged = true;
    sources[locale] ??= {};
    if (hash === undefined) delete sources[locale][change.path];
    else sources[locale][change.path] = hash;
  }
  return isChanged;
}

function moveKey(sources: TranslationSources, change: KeyChange): void {
  for (const records of Object.values(sources)) {
    const hash = ownValue(records, change.path);
    delete records[change.path];
    if (change.newPath !== undefined && hash !== undefined)
      records[change.newPath] = hash;
  }
}

/** Applies a change to the review tracking, and answers whether the manifest must be written back. */
function applyChange(manifest: WorkspaceManifest, change: KeyChange): boolean {
  const isNew = manifest.sources === undefined;
  const sources = (manifest.sources ??= {});
  if (change.texts)
    return recordTexts(sources, manifest.defaultLocale, change) || isNew;
  moveKey(sources, change);
  return true;
}

/** Records, in the manifest, the base text each translation of an added workspace was written for. */
export function trackSources(store: KeyStore, workspace: string): KeyStore {
  return {
    ...store,
    track: (change) =>
      updateManifest(workspace, (manifest) => applyChange(manifest, change)),
    trackAll: (changes) =>
      updateManifest(workspace, (manifest) =>
        changes.map((change) => applyChange(manifest, change)).includes(true),
      ),
  };
}

/** The locales of a key whose translation was written for another base text than the current one. */
export function outdatedLocales(
  sources: TranslationSources | undefined,
  messages: LocaleMessages,
  base: string,
  path: string,
): string[] {
  const source = baseText(messages, base, path);
  if (!sources || source === undefined) return [];
  const current = fingerprint(source);
  return Object.entries(sources)
    .filter(([locale, records]) => {
      const recorded = ownValue(records, path);
      return (
        recorded !== undefined &&
        recorded !== current &&
        !isMissing(getValueAtPath(messages[locale], path))
      );
    })
    .map(([locale]) => locale);
}
