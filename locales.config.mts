import { CompileErrorCodes } from "@intlify/message-compiler";
import { defineLocaleChecks } from "@antelopejs/tooling-configs/locales";
import { readdirSync, readFileSync } from "node:fs";

const POSITION = "dms_lang.drawer.position";
const CATALOG_NAME = /^lang-[a-z]{2}-[A-Z]{2}\.json$/;

const source = readFileSync(
  new URL("src/utils/errors.ts", import.meta.url),
  "utf8",
);
const between = (start: string, end: string) =>
  source.slice(source.indexOf(start), source.indexOf(end));
const reasons = [
  ...between("ERROR_STATUS = {", "} as const").matchAll(/^\s+(\w+):/gm),
  ...between("export type ErrorReason", "export type ErrorDetails").matchAll(
    /"(\w+)"/g,
  ),
].map(([, reason]) => `dms_lang.errors.${reason}`);
if (reasons.length <= 30) throw new Error("the error reasons were not found");

export default defineLocaleChecks({
  atLeast: 101,
  untranslated: true,
  backendKeys: /^dms_lang\./,
  required: [
    { keys: reasons, reason: "an error the API answers with" },
    {
      keys: Object.keys(CompileErrorCodes).map(
        (name) => `dms_lang.errors.message_syntax.${name.toLowerCase()}`,
      ),
      reason: "an error of the message compiler",
    },
  ],
  *check(catalogs) {
    for (const file of readdirSync(
      new URL("frontend-vue/i18n/locales", import.meta.url),
    ))
      if (file.endsWith(".json") && !CATALOG_NAME.test(file))
        yield `${file}: a catalog is named lang-<locale>.json`;
    if (!catalogs.has("fr-FR")) yield "lang-fr-FR.json: the catalog is missing";
    for (const [locale, messages] of catalogs)
      if (!/\{index\}.*\{total\}/.test(messages.get(POSITION) ?? ""))
        yield `${locale}: "${POSITION}" does not read {index} before {total}`;
  },
});
