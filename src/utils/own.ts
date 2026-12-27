import { fail } from "./errors";
import { readJsonForWrite, writeJson } from "./json";
import type { KeyStore } from "./keys";
import {
  getLocaleCodes,
  loadMessages,
  ownWriteTargets,
  uncoveredValue,
} from "./registry";
import { projectBaseLocale } from "./catalog";

function writeTargets(locale: string): (segments: string[]) => string {
  const targetOf = ownWriteTargets(locale);
  return (segments) => {
    const target = targetOf(segments);
    if (target === null)
      fail("undeclared_locale", { locale }, "no_project_file");
    return target;
  };
}

/** The key store of the project files (default): the modules are a read-only layer under them. */
export function ownKeyStore(): KeyStore {
  return {
    locales: getLocaleCodes("own"),
    baseLocale: projectBaseLocale(),
    messages: loadMessages("own"),
    reference: loadMessages("external"),
    load: (locale, segments) =>
      readJsonForWrite(writeTargets(locale)(segments)),
    fileOf: writeTargets,
    uncovered: uncoveredValue,
    save: (locale, data, segments) =>
      writeJson(writeTargets(locale)(segments), data),
  };
}
