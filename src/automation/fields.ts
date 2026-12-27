import type { JsonSchema } from "@antelopejs/interface-dms-automation";
import { z } from "zod";
import { type FlatResult, isRowMissing } from "../utils/resolve";
import { coveragePercent } from "../utils/coverage";
import { hasLeaf, type KeyStore } from "../utils/keys";
import { ownValue } from "../utils/own-value";
import { getValueAtPath, isMissing } from "../utils/tree";

export const MAX_WORKSPACE_LENGTH = 64;
export const MAX_KEY_LENGTH = 512;
export const MAX_LOCALE_LENGTH = 35;
export const MAX_TEXT_LENGTH = 10_000;
export const MAX_LIST_ITEMS = 100;

export const WORKSPACE_PORT: JsonSchema = {
  type: "string",
  maxLength: MAX_WORKSPACE_LENGTH,
  description: "$dms_lang.automation.hints.workspace",
};
export const KEY_PORT: JsonSchema = {
  type: "string",
  maxLength: MAX_KEY_LENGTH,
  description: "$dms_lang.automation.hints.key",
};
export const LOCALE_PORT: JsonSchema = {
  type: "string",
  maxLength: MAX_LOCALE_LENGTH,
  description: "$dms_lang.automation.hints.locale",
};
export const KEY_PREFIX_PORT: JsonSchema = {
  type: "string",
  maxLength: MAX_KEY_LENGTH,
  description: "$dms_lang.automation.hints.keyPrefix",
};
export const STRING: JsonSchema = { type: "string" };
export const NUMBER: JsonSchema = { type: "number" };
export const BOOLEAN: JsonSchema = { type: "boolean" };
export const STRINGS: JsonSchema = { type: "array", items: { type: "string" } };
export const OBJECT: JsonSchema = { type: "object" };

/** A translation workspace a write targets: required. */
export const workspaceField = z
  .string()
  .trim()
  .min(1)
  .max(MAX_WORKSPACE_LENGTH);
/** A translation workspace a read targets: empty is the project files. */
export const readWorkspaceField = z
  .string()
  .trim()
  .max(MAX_WORKSPACE_LENGTH)
  .optional()
  .transform((value) => value || "default");
export const keyField = z.string().min(1).max(MAX_KEY_LENGTH);
export const localeField = z.string().trim().min(1).max(MAX_LOCALE_LENGTH);
export const optionalLocaleField = z
  .string()
  .trim()
  .max(MAX_LOCALE_LENGTH)
  .optional()
  .transform((value) => value ?? "");
export const keyPrefixField = z
  .string()
  .max(MAX_KEY_LENGTH)
  .optional()
  .transform((value) => value ?? "");
export const localesField = z
  .array(z.string().max(MAX_LOCALE_LENGTH))
  .max(MAX_LIST_ITEMS)
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

/** Whether a key is `prefix` or under it as a namespace; every key when the prefix is empty. */
export function matchesPrefix(key: string, prefix: string): boolean {
  return prefix === "" || key === prefix || key.startsWith(`${prefix}.`);
}

export interface LocaleFigures {
  coverage: number;
  missing: number;
}

/** The coverage of a language as the rows of its workspace count it. */
export function figuresOf(flat: FlatResult, locale: string): LocaleFigures {
  const missing = ownValue(flat.localeMissing, locale) ?? 0;
  return {
    coverage: coveragePercent(flat.totalKeys - missing, flat.totalKeys),
    missing,
  };
}

/** The keys a write gives a text in one language, and those whose text it clears. */
export interface PlannedKeys {
  written: string[];
  cleared: string[];
}

/** The {@link figuresOf} a language will have once a write to `store` is done, from the rows before it. */
export function figuresAfter(
  flat: FlatResult,
  store: KeyStore,
  locale: string,
  { written, cleared }: PlannedKeys,
): LocaleFigures {
  const rows = new Map(flat.rows.map((row) => [row.key, row]));
  const { [locale]: _written, ...others } = store.messages;
  let totalKeys = flat.totalKeys;
  let missing = ownValue(flat.localeMissing, locale) ?? 0;
  const count = (key: string, isListed: boolean, hasText: boolean) => {
    const row = rows.get(key);
    totalKeys += Number(isListed) - Number(row !== undefined);
    missing += Number(isListed && !hasText);
    if (row !== undefined) missing -= Number(isRowMissing(row, locale));
  };
  for (const key of written) count(key, true, true);
  for (const key of cleared) {
    const segments = key.split(".");
    const uncovered = store.uncovered?.(locale, segments);
    const inherited = getValueAtPath(ownValue(store.reference, locale), key);
    count(
      key,
      uncovered !== undefined || hasLeaf(others, segments),
      !isMissing(uncovered) || !isMissing(inherited),
    );
  }
  return {
    coverage: coveragePercent(totalKeys - missing, totalKeys),
    missing,
  };
}
