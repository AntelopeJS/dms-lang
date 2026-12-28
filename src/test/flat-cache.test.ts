import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "chai";
import { AddFrontendModule } from "@antelopejs/interface-dms/page";
import { localeStats } from "../utils/blocks";
import {
  getTranslationConfig,
  setTranslationConfig,
  type TranslationConfig,
} from "../utils/config";
import { keyStoreOf, reviewStoreOf } from "../utils/key-stores";
import { createKey, markReviewed, updateKey } from "../utils/keys";
import { hasMessageIssue } from "../utils/message-check";
import { namespaceCoverage } from "../utils/namespaces";
import { ownKeyStore } from "../utils/own";
import { initializeLocaleRegistry } from "../utils/registry";
import { flatCounts, resolveFlat, resolveRow } from "../utils/resolve";
import { addLocale, createWorkspace } from "../utils/workspaces";
import { useProjectFiles } from "./helpers/project";

const WORKSPACE = "cache-shop";

function issuesOf(key: string): string[] | undefined {
  return resolveRow(WORKSPACE, key)?.issues;
}

describe("[integration] resolved workspaces are cached and checked once", () => {
  let directory: string;
  let previous: TranslationConfig;

  before(() => {
    previous = getTranslationConfig();
    directory = mkdtempSync(join(tmpdir(), "dms-lang-cache-"));
    setTranslationConfig({ workspacesDir: directory, editable: true });
    createWorkspace(WORKSPACE, { code: "en" });
    addLocale(WORKSPACE, { code: "fr" });
    addLocale(WORKSPACE, { code: "de" });
    const store = keyStoreOf(WORKSPACE);
    createKey(store, "cart.total", { en: "Total {amount}", fr: "Total" });
    createKey(store, "cart.items", { en: "One | Many", fr: "Un | {count}" });
    createKey(store, "home.title", { en: "Home ", fr: "Accueil" });
  });

  after(() => {
    setTranslationConfig(previous);
    rmSync(directory, { recursive: true, force: true });
  });

  it("serves the same result until a write or a file changed by hand", () => {
    const first = resolveFlat(WORKSPACE);
    expect(resolveFlat(WORKSPACE)).to.equal(first);
    updateKey(keyStoreOf(WORKSPACE), "home.title", { de: "Start" });
    const written = resolveFlat(WORKSPACE);
    expect(written).to.not.equal(first);
    expect(written.localeMissing.de).to.equal(2);
    writeFileSync(join(directory, WORKSPACE, "de.json"), "{}");
    expect(resolveFlat(WORKSPACE).localeMissing.de).to.equal(3);
  });

  it("flags the texts with an issue, the base checked alone", () => {
    expect(issuesOf("cart.total")).to.deep.equal(["fr"]);
    expect(issuesOf("cart.items")).to.equal(undefined);
    expect(issuesOf("home.title")).to.deep.equal(["en"]);
    expect(hasMessageIssue("Hi", "Salut @")).to.equal(true);
    expect(hasMessageIssue("{n} item | {n} items", "{n} | {n} | {n}")).to.equal(
      true,
    );
    expect(hasMessageIssue("Hi {name}", "Salut {name}")).to.equal(false);
    expect(hasMessageIssue("Hi", "")).to.equal(false);
  });

  it("counts the issues of a language with the rule of the queue", () => {
    const stats = localeStats(WORKSPACE, "fr").items;
    expect(stats.find((item) => item.id === "issues")?.value).to.equal(1);
  });

  it("answers the figures a write changed with its row", () => {
    expect(flatCounts(WORKSPACE)).to.deep.include({
      totalKeys: 3,
      baseMissing: 0,
    });
    expect(resolveRow(WORKSPACE, "nope")).to.equal(undefined);
  });

  it("rebuilds only the row a write changed, its review mark included", () => {
    const untouched = resolveRow(WORKSPACE, "cart.total");
    updateKey(keyStoreOf(WORKSPACE), "home.title", { en: "Welcome" });
    expect(resolveRow(WORKSPACE, "cart.total")).to.equal(untouched);
    expect(resolveRow(WORKSPACE, "home.title")).to.deep.include({
      values: { de: undefined, en: "Welcome", fr: "Accueil" },
      outdated: ["fr"],
    });
    markReviewed(reviewStoreOf(WORKSPACE), "home.title");
    expect(resolveRow(WORKSPACE, "home.title")).to.not.have.property(
      "outdated",
    );
  });

  it("aggregates the coverage by namespace, the neediest first", () => {
    const coverage = namespaceCoverage(WORKSPACE);
    expect(coverage.locales).to.deep.equal(["de", "fr"]);
    expect(coverage.namespaces).to.deep.equal([
      { namespace: "cart", keys: 2, missing: { de: 2, fr: 0 } },
      { namespace: "home", keys: 1, missing: { de: 1, fr: 0 } },
    ]);
  });

  it("marks a text translated after its key as outdated once the base text changes", () => {
    updateKey(keyStoreOf(WORKSPACE), "cart.items", { de: "Eins | Viele" });
    updateKey(keyStoreOf(WORKSPACE), "cart.items", { en: "One item | Many" });
    expect(resolveRow(WORKSPACE, "cart.items")?.outdated).to.deep.equal([
      "fr",
      "de",
    ]);
  });
});

describe("[integration] the rows of the project files over the installed modules", () => {
  let directory: string;
  const project = useProjectFiles();

  before(() => {
    directory = mkdtempSync(join(tmpdir(), "dms-lang-cache-module-"));
  });
  after(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("keeps the rows of the other keys after a write to a project key", () => {
    project.reset();
    const untouched = resolveRow("default", "shop.pay");
    expect(untouched?.values.en).to.equal("Pay {price}");
    updateKey(ownKeyStore(), "shop.title", { en: "Store" });
    expect(resolveRow("default", "shop.title")?.values.en).to.equal("Store");
    expect(resolveRow("default", "shop.pay")).to.equal(untouched);
  });

  it("rebuilds a project row when the module text under it is edited by hand, its issues included", async () => {
    const locales = join(directory, "i18n", "locales");
    mkdirSync(locales, { recursive: true });
    const file = join(locales, "cached-en-GB.json");
    writeFileSync(file, JSON.stringify({ cachedModule: { hello: "Hello" } }));
    await AddFrontendModule({
      name: "dms-lang-test-cached",
      sourcePath: directory,
      renderer: { name: "vue", version: "3" },
      priority: 10,
    });
    await initializeLocaleRegistry();
    project.reset();
    project.put("app-fr-FR.json", { cachedModule: { hello: "Bonjour" } });
    const before = resolveRow("default", "cachedModule.hello");
    expect(before?.inherited?.en).to.equal("Hello");
    expect(before).to.not.have.property("issues");
    writeFileSync(
      file,
      JSON.stringify({ cachedModule: { hello: "Hello {name}" } }),
    );
    const after = resolveRow("default", "cachedModule.hello");
    expect(after?.inherited?.en).to.equal("Hello {name}");
    expect(after?.issues).to.deep.equal(["fr"]);
  });
});

describe("[integration] the rows of the installed modules under the project files", () => {
  let directory: string;
  const project = useProjectFiles();

  before(async () => {
    directory = mkdtempSync(join(tmpdir(), "dms-lang-cache-kept-"));
    const locales = join(directory, "i18n", "locales");
    mkdirSync(locales, { recursive: true });
    writeFileSync(
      join(locales, "kept-en-GB.json"),
      JSON.stringify({
        kept: { steps: { 0: "First" }, box: { title: "Box" }, alone: "Alone" },
      }),
    );
    await AddFrontendModule({
      name: "dms-lang-test-kept",
      sourcePath: directory,
      renderer: { name: "vue", version: "3" },
      priority: 10,
    });
    await initializeLocaleRegistry();
  });
  beforeEach(() => project.reset());
  after(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("drops the override of a list item once the project has a text there, which a list of the keys written misses", () => {
    project.put("app-en-GB.json", { kept: { steps: ["Mine"] } });
    expect(resolveRow("modules", "kept.steps.0")?.overrides).to.deep.equal({
      en: "Mine",
    });
    project.put("app-en-GB.json", { kept: { steps: "Mine" } });
    const row = resolveRow("modules", "kept.steps.0");
    expect(row?.overridden).to.equal(false);
    expect(row).to.not.have.property("overrides");
  });

  it("reads an override under a namespace another language holds as a text, which the merged keys of the languages miss", () => {
    project.put("app-fr-FR.json", { kept: { box: "Boîte" } });
    project.put("app-en-GB.json", { kept: { box: { title: "Mine" } } });
    expect(resolveRow("modules", "kept.box.title")?.overrides).to.deep.equal({
      en: "Mine",
    });
    project.put("app-en-GB.json", { kept: { box: { title: "Ours!" } } });
    expect(resolveRow("modules", "kept.box.title")?.overrides).to.deep.equal({
      en: "Ours!",
    });
  });

  it("keeps the texts of a row whose override is removed, not the override nor the row a caller holds", () => {
    project.put("app-en-GB.json", { kept: { alone: "Mine" } });
    const overridden = resolveRow("modules", "kept.alone");
    project.put("app-en-GB.json", {});
    const row = resolveRow("modules", "kept.alone");
    expect(row?.overridden).to.equal(false);
    expect(row).to.not.have.property("overrides");
    expect(row?.values).to.equal(overridden?.values);
    expect(overridden?.overrides).to.deep.equal({ en: "Mine" });
  });
});
