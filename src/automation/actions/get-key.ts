import { z } from "zod";
import { resolveWorkspaceId } from "../../utils/catalog";
import { validateKeyPath } from "../../utils/json";
import { ownValue } from "../../utils/own-value";
import {
  type FlatRow,
  isRowMissing,
  lookupTexts,
  resolveFlat,
} from "../../utils/resolve";
import { isMissing, type TranslationValue } from "../../utils/tree";
import {
  BOOLEAN,
  KEY_PORT,
  keyField,
  OBJECT,
  readWorkspaceField,
  STRING,
  STRINGS,
  WORKSPACE_PORT,
} from "../fields";
import { objectSchema, readAction } from "../support";

const input = z.object({ workspace: readWorkspaceField, key: keyField });

function present(
  values: Record<string, TranslationValue> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values ?? {}).flatMap(([locale, value]) =>
      value === undefined || value === null || isMissing(String(value))
        ? []
        : [[locale, String(value)]],
    ),
  );
}

/** The row of a key only the modules hold: none when no language has a text for it. */
function moduleRow(
  key: string,
  texts: Record<string, string>,
): FlatRow | undefined {
  return Object.keys(texts).length > 0
    ? { key, values: {}, inherited: texts }
    : undefined;
}

export const getKeyAction = readAction({
  id: "lang.get-key",
  icon: "i-ph-key",
  inputSchema: objectSchema(
    { workspace: { ...WORKSPACE_PORT, default: "default" }, key: KEY_PORT },
    ["key"],
  ),
  outputSchema: objectSchema({
    exists: BOOLEAN,
    isNamespace: BOOLEAN,
    key: STRING,
    workspace: STRING,
    baseLocale: STRING,
    baseText: STRING,
    values: OBJECT,
    inherited: OBJECT,
    overridden: BOOLEAN,
    missingLocales: STRINGS,
    outdated: STRINGS,
    issues: STRINGS,
  }),
  input,
  run(request) {
    const workspace = resolveWorkspaceId(request.workspace);
    const key = validateKeyPath(request.key).join(".");
    const flat = resolveFlat(workspace);
    const lookup = lookupTexts(workspace, key);
    const row =
      flat.rows.find((entry) => entry.key === key) ??
      moduleRow(key, lookup.texts);
    const values = present(row?.values);
    const inherited = present(row?.inherited);
    return {
      exists: row !== undefined,
      isNamespace: lookup.isNamespace,
      key,
      workspace,
      baseLocale: flat.defaultLocale,
      baseText: ownValue(lookup.texts, flat.defaultLocale) ?? "",
      values,
      inherited,
      overridden:
        row?.overridden === true ||
        Object.keys(values).some((locale) => Object.hasOwn(inherited, locale)),
      missingLocales: row
        ? flat.locales.filter((locale) => isRowMissing(row, locale))
        : [],
      outdated: row?.outdated ?? [],
      issues: row?.issues ?? [],
    };
  },
});
