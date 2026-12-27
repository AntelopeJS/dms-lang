import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import { expect } from "chai";
import { GetMetadata } from "@antelopejs/interface-core";
import { PageMetadata } from "@antelopejs/interface-dms/page";
import { LangWorkspaceController } from "../pages/workspace";
import { manageLanguagesAction } from "../pages/actions";
import { languagesTable } from "../pages/languages-table";
import { workspaceKpis } from "../utils/blocks";
import { resolveWorkspaceId, workspaceRecord } from "../utils/catalog";
import { coveragePercent } from "../utils/coverage";
import {
  getTranslationConfig,
  setTranslationConfig,
  type TranslationConfig,
} from "../utils/config";
import { backupWorkspace, importWorkspace } from "../utils/export";
import { baseConfirm, removalConfirm } from "../utils/dialogs";
import { workspaceSnippet } from "../utils/snippets";
import { listLanguages } from "../utils/languages";
import { keyStoreOf } from "../utils/key-stores";
import { createKey, updateKey } from "../utils/keys";
import { resolveFlat } from "../utils/resolve";
import { jsonTrees, type LocaleTree, readText } from "./helpers/files";
import {
  addLocale,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  readWorkspaceLocale,
  removeLocale,
  renameWorkspace,
  setWorkspaceDefaultLocale,
  updateWorkspaceDetails,
  writeNewWorkspace,
} from "../utils/workspaces";
import { expectError } from "./errors";

const WORKSPACE = "core-shop";
const API_BASE = "http://127.0.0.1:5021";
/** A modification time a copy that keeps it (`cp -p`, `rsync -a`) leaves on two files alike. */
const KEPT_TIME = 1_700_000_000;
/** Longer than the clock tick of a file system's change times. */
const CLOCK_TICK_MS = 50;

/** The keys KPI with two keys missing their base text: the namespaces, then the warning. */
const KEYS_DETAIL = {
  key: "dms_lang.kpis.keys_detail_base_missing",
  params: {
    namespaces: {
      key: "dms_lang.kpis.keys_detail",
      params: { n: { type: "count", value: 1 } },
    },
    missing: {
      key: "dms_lang.kpis.keys_base_missing",
      params: { n: { type: "count", value: 2 } },
    },
  },
};

function writeFile(path: string, data: LocaleTree): void {
  writeFileSync(path, JSON.stringify(data));
}

describe("[integration] workspace data model", () => {
  let directory: string;
  let previous: TranslationConfig;

  before(() => {
    previous = getTranslationConfig();
    directory = mkdtempSync(join(tmpdir(), "dms-lang-workspaces-"));
    setTranslationConfig({
      workspacesDir: join(directory, "ws"),
      editable: true,
    });
    createWorkspace(
      "Core-Shop",
      { code: "en_gb" },
      { description: "Shop", type: "website" },
    );
    addLocale(WORKSPACE, { code: "fr" });
    addLocale(WORKSPACE, { code: "nl" });
    createKey(keyStoreOf(WORKSPACE), "home.title", {
      "en-GB": "Home",
      fr: "Accueil",
    });
    createKey(keyStoreOf(WORKSPACE), "home.cta", { "en-GB": "Buy" });
  });

  after(() => {
    setTranslationConfig(previous);
    rmSync(directory, { recursive: true, force: true });
  });

  it("stores ids in lower case and compares them without case", () => {
    expect(listWorkspaces().map((workspace) => workspace.id)).to.deep.equal([
      WORKSPACE,
    ]);
    expect(resolveWorkspaceId("CORE-SHOP")).to.equal(WORKSPACE);
    expect(listWorkspaces()[0]).to.include({
      description: "Shop",
      type: "website",
    });
  });

  it("answers 404 for an unknown workspace without any disk path", () => {
    const body = expectError(
      () => resolveWorkspaceId("nope"),
      404,
      "unknown_workspace",
    );
    expect(body.message).to.equal("$dms_lang.errors.unknown_workspace");
    expect(body.id).to.equal("nope");
    expectError(() => resolveFlat("nope"), 404, "unknown_workspace");
  });

  it("lists a folder created by hand with capitals under its lower-case id", () => {
    mkdirSync(join(directory, "ws", "Core-Upper"));
    writeFile(join(directory, "ws", "Core-Upper", "en.json"), { hello: "Hi" });
    expect(resolveFlat("core-upper").totalKeys).to.equal(1);
    expectError(
      () => createWorkspace("CORE-UPPER", { code: "en" }),
      409,
      "workspace_exists",
    );
    rmSync(join(directory, "ws", "Core-Upper"), { recursive: true });
  });

  it("detects duplicate languages on the canonical code and keeps the base", () => {
    expectError(
      () => addLocale(WORKSPACE, { code: "EN-gb" }),
      409,
      "locale_exists",
    );
    expect(addLocale(WORKSPACE, { code: "fr_be" })).to.deep.equal({
      code: "fr-BE",
      sameLanguage: ["fr"],
    });
    expectError(() => removeLocale(WORKSPACE, "en-GB"), 409, "base_locale");
    removeLocale(WORKSPACE, "FR-be");
  });

  it("takes the keys of every language and counts an empty base as missing", () => {
    writeFile(join(directory, "ws", WORKSPACE, "nl.json"), {
      home: { only_nl: "Alleen", blank: "  " },
    });
    const flat = resolveFlat(WORKSPACE);
    expect(flat.rows.map((row) => row.key)).to.include.members([
      "home.title",
      "home.cta",
      "home.only_nl",
      "home.blank",
    ]);
    expect(flat.baseMissing).to.equal(2);
    expect(flat.localeMissing.nl).to.equal(3);
    const keys = workspaceKpis(WORKSPACE).items.find(
      (item) => item.id === "keys",
    );
    expect(keys?.detail).to.deep.equal(KEYS_DETAIL);
    expect(keys?.detailTone).to.equal("warning");
    setWorkspaceDefaultLocale(WORKSPACE, "nl");
    expect(resolveFlat(WORKSPACE).totalKeys).to.equal(flat.totalKeys);
    setWorkspaceDefaultLocale(WORKSPACE, "en-GB");
    writeFile(join(directory, "ws", WORKSPACE, "nl.json"), {});
  });

  it("flags a translation written for an older base text", () => {
    updateKey(keyStoreOf(WORKSPACE), "home.title", { fr: "Accueil" });
    updateKey(keyStoreOf(WORKSPACE), "home.title", { "en-GB": "Homepage" });
    const row = resolveFlat(WORKSPACE).rows.find(
      (entry) => entry.key === "home.title",
    );
    expect(row?.outdated).to.deep.equal(["fr"]);
    updateKey(keyStoreOf(WORKSPACE), "home.title", { fr: "Page d'accueil" });
    const fixed = resolveFlat(WORKSPACE).rows.find(
      (entry) => entry.key === "home.title",
    );
    expect(fixed?.outdated).to.equal(undefined);
    const files = readText(join(directory, "ws", WORKSPACE, "fr.json"));
    expect(JSON.parse(files)).to.deep.equal({
      home: { title: "Page d'accueil" },
    });
  });

  describeManifestWrites(() => directory);
  describeLanguages();
  describePublicAccess();
  describePublicCache();
});

function describeLanguages(): void {
  it("answers 404 when confirming a language the workspace does not have", () => {
    expectError(() => baseConfirm(WORKSPACE, "de"), 404, "unknown_locale");
    expectError(
      () => removalConfirm(WORKSPACE, "xx", API_BASE),
      404,
      "unknown_locale",
    );
    expect(removalConfirm(WORKSPACE, "NL", API_BASE).params?.file).to.equal(
      "nl.json",
    );
  });

  it("lists the languages in the workspace order, the base with its real coverage", () => {
    const rows = listLanguages(WORKSPACE).results;
    expect(rows.map((row) => row.code)).to.deep.equal(
      resolveFlat(WORKSPACE).locales,
    );
    const base = rows.find((row) => row.isBase);
    expect(base?.coverage).to.equal(
      coveragePercent(base?.translated ?? 0, base?.total ?? 0),
    );
  });

  it("leaves the sort to the languages table, the base pinned", () => {
    const { options } = languagesTable(manageLanguagesAction).serializeSync();
    expect(options?.pinnedRows).to.deep.equal({
      field: "isBase",
      equals: true,
    });
    expect(options?.defaultSort).to.deep.equal({ field: "coverage" });
    expect(options?.source?.capabilities.sort).to.not.equal(true);
  });

  it("fills a partial file from its language and the base in the fetch snippet", async () => {
    addLocale(WORKSPACE, { code: "fr-BE" });
    const { workspacesDir } = getTranslationConfig();
    writeFile(join(workspacesDir, WORKSPACE, "fr-BE.json"), {
      home: { cta: "Acheter" },
    });
    const served = async (url: string) => {
      const code = url.split("/").pop()?.replace(".json", "") ?? "";
      const file = readWorkspaceLocale(WORKSPACE, code);
      return { ok: file !== null, json: async () => file?.messages };
    };
    const { code } = workspaceSnippet(WORKSPACE, "fetch", API_BASE);
    const run = async (language: string) => {
      const messages: unknown = await runInNewContext(
        `(async () => { ${code}
return messages; })()`,
        { fetch: served, navigator: { language } },
      );
      const plain: unknown = JSON.parse(JSON.stringify(messages));
      return plain;
    };
    expect(await run("fr-BE")).to.deep.equal({
      home: { title: "Page d'accueil", cta: "Acheter" },
    });
    expect(await run("nl-BE")).to.deep.equal({
      home: { title: "Homepage", cta: "Buy" },
    });
    removeLocale(WORKSPACE, "fr-BE");
  });
}

function describePublicAccess(): void {
  it("serves the language alone when the exact code does not exist", () => {
    expect(readWorkspaceLocale(WORKSPACE, "fr-FR")?.code).to.equal("fr");
    expect(readWorkspaceLocale("CORE-SHOP", "EN-GB")?.code).to.equal("en-GB");
    expect(readWorkspaceLocale(WORKSPACE, "de")).to.equal(null);
    expect(readWorkspaceLocale("default", "en")).to.equal(null);
  });

  it("opens the public files to any origin, preflight included", async () => {
    const url = `${API_BASE}/i18n/${WORKSPACE}/fr-FR.json`;
    const origin = { Origin: "https://www.example.com" };
    const response = await fetch(url, { headers: origin });
    expect(response.status).to.equal(200);
    expect(response.headers.get("access-control-allow-origin")).to.equal("*");
    expect(response.headers.get("access-control-allow-credentials")).to.equal(
      null,
    );
    expect(response.headers.get("content-language")).to.equal("fr");
    const preflight = await fetch(url, {
      method: "OPTIONS",
      headers: { ...origin, "Access-Control-Request-Method": "GET" },
    });
    expect(preflight.status).to.equal(204);
    expect(preflight.headers.get("access-control-allow-origin")).to.equal("*");
    const missing = await fetch(`${API_BASE}/i18n/${WORKSPACE}/de.json`, {
      headers: origin,
    });
    expect(missing.status).to.equal(404);
    expect(missing.headers.get("access-control-allow-origin")).to.equal("*");
  });

  it("backs a workspace up with its manifest and restores it", () => {
    const backup = backupWorkspace(WORKSPACE);
    expect(backup).to.include({
      format: "dms-lang.workspace",
      defaultLocale: "en-GB",
      type: "website",
    });
    const restorable = { ...backup, messages: jsonTrees(backup.messages) };
    const id = importWorkspace({ ...restorable, id: "core-restored" });
    expect(backupWorkspace(id).messages).to.deep.equal(backup.messages);
    expectError(
      () => importWorkspace({ ...restorable, id }),
      409,
      "workspace_exists",
    );
    expectError(
      () => importWorkspace({ id: "core-bad", messages: { en: { a: 1 } } }),
      400,
      "invalid_value",
    );
    const legacy = importWorkspace({
      id: "core-legacy",
      messages: { fr: { a: "A" }, en: { a: "B" } },
    });
    expect(backupWorkspace(legacy).defaultLocale).to.equal("fr");
  });

  it("imports a backup through the checks of a key write", () => {
    const imported = importWorkspace({
      id: "core-checked",
      locales: [{ code: "EN", name: " English ", flag: " " }],
      messages: { en: { a: { b: "B", empty: " " }, gone: { x: "" } } },
    });
    const backup = backupWorkspace(imported);
    expect(backup.messages).to.deep.equal({ en: { a: { b: "B" } } });
    expect(backup.locales).to.deep.equal([{ code: "en", name: "English" }]);
    expectError(
      () =>
        importWorkspace({ id: "core-mail", messages: { en: { a: "x@y" } } }),
      400,
      "invalid_message",
    );
    expectError(
      () =>
        importWorkspace({
          id: "core-clash",
          messages: { en: { a: "A" }, fr: { a: { b: "B" } } },
        }),
      409,
      "key_conflict",
    );
    expectError(
      () =>
        importWorkspace({ id: "core-dots", messages: { en: { "a.b": "A" } } }),
      400,
      "invalid_key_path",
    );
  });

  it("refuses a backup holding one language under two spellings instead of losing the texts of one", () => {
    expectError(
      () =>
        importWorkspace({
          id: "core-spellings",
          locales: [{ code: "fr-FR" }],
          messages: { "fr-FR": { a: "A" }, fr_FR: { b: "B" } },
        }),
      409,
      "locale_exists",
    );
  });
}

function describeManifestWrites(directoryOf: () => string): void {
  it("stops a write on a manifest that is not valid JSON instead of wiping it", () => {
    createWorkspace("core-corrupt", { code: "en" }, { description: "Kept" });
    const manifest = join(
      directoryOf(),
      "ws",
      "core-corrupt",
      ".workspace.json",
    );
    writeFileSync(manifest, "{ broken");
    expectError(
      () => updateWorkspaceDetails("core-corrupt", { type: "website" }),
      500,
      "server_error",
    );
    expectError(
      () => addLocale("core-corrupt", { code: "fr" }),
      500,
      "server_error",
    );
    expect(readText(manifest)).to.equal("{ broken");
  });
}

describe("[integration] the workspace page's record", () => {
  it("reads the workspace of its URL as the workspace page's record", async () => {
    const metadata = GetMetadata(LangWorkspaceController, PageMetadata);
    expect(metadata.layout?.options).to.have.property(
      "record",
      workspaceRecord,
    );
    const record = (workspace?: string) =>
      workspaceRecord({
        tenantId: "",
        user: undefined,
        query: workspace ? { workspace } : {},
      });
    expect(await record()).to.include({ id: "default" });
    expect(await record("Modules")).to.include({ id: "modules" });
    expect(await record("nope")).to.equal(undefined);
    expect(metadata.pageInfo?.parentSlug).to.match(/\/workspaces$/);
  });
});

function describePublicCache(): void {
  it("serves a file again as soon as a write or a hand edit changed it", () => {
    const { workspacesDir } = getTranslationConfig();
    const served = () => readWorkspaceLocale(WORKSPACE, "nl")?.messages;
    expect(served()).to.deep.equal({});
    updateKey(keyStoreOf(WORKSPACE), "home.cta", { nl: "Koop" });
    expect(served()).to.deep.equal({ home: { cta: "Koop" } });
    writeFile(join(workspacesDir, WORKSPACE, "nl.json"), {
      home: { cta: "Kopen" },
    });
    expect(served()).to.deep.equal({ home: { cta: "Kopen" } });
    updateKey(keyStoreOf(WORKSPACE), "home.cta", { nl: null });
  });

  it("serves a file replaced with its modification time kept", async () => {
    const { workspacesDir } = getTranslationConfig();
    const file = join(workspacesDir, WORKSPACE, "nl.json");
    const replace = (cta: string) => {
      writeFile(file, { home: { cta } });
      utimesSync(file, KEPT_TIME, KEPT_TIME);
    };
    replace("Buy");
    expect(readWorkspaceLocale(WORKSPACE, "nl")?.messages).to.deep.equal({
      home: { cta: "Buy" },
    });
    await setTimeout(CLOCK_TICK_MS);
    replace("Pay");
    expect(readWorkspaceLocale(WORKSPACE, "nl")?.messages).to.deep.equal({
      home: { cta: "Pay" },
    });
    writeFile(file, {});
  });

  it("serves the right file once two workspaces swap names", () => {
    const { workspacesDir } = getTranslationConfig();
    const seed = (title: string) => ({
      defaultLocale: "en",
      locales: [{ code: "en" }],
      messages: { en: { home: { title } } },
    });
    writeNewWorkspace("swap-live", seed("Old shop"));
    writeNewWorkspace("swap-next", seed("New shop"));
    for (const id of ["swap-live", "swap-next"])
      utimesSync(join(workspacesDir, id, "en.json"), KEPT_TIME, KEPT_TIME);
    expect(readWorkspaceLocale("swap-live", "en")?.messages).to.deep.equal({
      home: { title: "Old shop" },
    });
    renameWorkspace("swap-live", "swap-old");
    renameWorkspace("swap-next", "swap-live");
    expect(readWorkspaceLocale("swap-live", "en")?.messages).to.deep.equal({
      home: { title: "New shop" },
    });
    deleteWorkspace("swap-live");
    deleteWorkspace("swap-old");
  });
}
