import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { JsonObject } from "@antelopejs/interface-dms-automation";
import { expect } from "chai";
import { checkMessageData } from "../automation/data/check-message";
import { formatMessageData } from "../automation/data/format-message";
import { languageNameData } from "../automation/data/language-name";
import { coverageBelowTrigger } from "../automation/triggers/coverage-below";
import { moduleTextsChangedTrigger } from "../automation/triggers/module-texts-changed";
import {
  getTranslationConfig,
  setTranslationConfig,
  type TranslationConfig,
} from "../utils/config";
import { keyStoreOf } from "../utils/key-stores";
import { createKey } from "../utils/keys";
import { renderMessage } from "../utils/render-message";
import { addLocale, createWorkspace } from "../utils/workspaces";
import { withoutFileReads } from "./helpers/files";

describe("[unit] message rendering", () => {
  it("fills named and list placeholders, lists missing parameters and resolves linked messages", () => {
    expect(
      renderMessage("Hi {name}, {0}!", { name: "Ann", 0: "welcome" }).text,
    ).to.equal("Hi Ann, welcome!");
    expect(renderMessage("Hi {name}").missingParams).to.deep.equal(["name"]);
    expect(
      renderMessage("See @:a.b and @.upper:c", {}, (key) =>
        key === "c" ? "cee" : "bee",
      ).text,
    ).to.equal("See bee and CEE");
    expect(renderMessage("Hi {name").compiles).to.equal(false);
  });
});

describe("[unit] Lang data nodes", () => {
  it("format-message: renders without reading any file, lists linked keys rendered empty, and reports a message that does not compile", () => {
    withoutFileReads(() => {
      expect(
        formatMessageData.evaluate({
          message: "Total {amount} @:x.y",
          params: { amount: 3 },
        }),
      ).to.deep.equal({
        text: "Total 3 ",
        compiles: true,
        missingParams: [],
        linkedKeys: ["x.y"],
      });
      expect(
        formatMessageData.evaluate({ message: "Hello {name" }),
      ).to.deep.include({ text: "", compiles: false });
    });
  });

  it("check-message: one reason at a time, with the verdict of the review queue", () => {
    const check = (baseText: string, text: string) =>
      checkMessageData.evaluate({ baseText, text });
    expect(check("Pay {price}", "Payer {price}")).to.deep.include({
      hasIssue: false,
    });
    expect(check("Pay {price}", "Payer")).to.deep.include({
      hasIssue: true,
      missingParams: ["price"],
    });
    expect(check("Pay", "Payer {prix}")).to.deep.include({
      hasIssue: true,
      unknownParams: ["prix"],
    });
    expect(check("a | b", "a")).to.deep.include({
      hasIssue: true,
      pluralFormsDiffer: true,
    });
    expect(check("Pay", "Payer ")).to.deep.include({
      hasIssue: true,
      extraSpaces: true,
    });
    expect(check("", "Hello {name")).to.deep.include({
      hasIssue: true,
      compiles: false,
      problems: ["unterminated_closing_brace"],
    });
    expect(check("Pay", "")).to.deep.include({
      isEmpty: true,
      hasIssue: false,
    });
  });

  it("language-name: the native name, the region only beside a sibling of the same language, another display language, an invalid code", () => {
    expect(languageNameData.evaluate({ code: "fr" })).to.deep.equal({
      name: "Français",
      code: "fr",
      language: "fr",
      valid: true,
    });
    expect(
      languageNameData.evaluate({ code: "pt-BR", siblings: ["pt-PT"] }).name,
    ).to.equal("Português (Brasil)");
    expect(
      languageNameData.evaluate({ code: "luo", inLanguage: "fr" }).name,
    ).to.equal("Luo");
    expect(
      languageNameData.evaluate({ code: "fr", inLanguage: "en" }).name,
    ).to.equal("French");
    expect(languageNameData.evaluate({ code: "zz-??" })).to.deep.include({
      valid: false,
      name: "zz-??",
    });
  });
});

describe("[unit] polling trigger payloads", () => {
  let directory: string;
  let previous: TranslationConfig | undefined;

  before(() => {
    try {
      previous = getTranslationConfig();
    } catch {
      previous = undefined;
    }
    directory = mkdtempSync(join(tmpdir(), "dms-lang-triggers-"));
    setTranslationConfig({ workspacesDir: directory, editable: true });
    createWorkspace("poll", { code: "en" });
    addLocale("poll", { code: "fr" });
    createKey(keyStoreOf("poll"), "a", { en: "A", fr: "Ah" });
  });

  after(() => {
    if (previous) setTranslationConfig(previous);
    rmSync(directory, { recursive: true, force: true });
  });

  it("coverage-below emits payloads with previousCoverage only on transitions, not fireOnStart", async () => {
    const crossed: JsonObject[] = [];
    const handle = await coverageBelowTrigger.activate(
      { workspace: "poll", threshold: 100 },
      (payload) => crossed.push(payload),
    );
    try {
      expect(crossed).to.deep.equal([]);
      createKey(keyStoreOf("poll"), "b", { en: "B" });
      handle.poll();
      expect(crossed).to.have.length(1);
      expect(crossed[0]).to.deep.include({
        workspace: "poll",
        workspaceKind: "added",
        locale: "fr",
        coverage: 50,
        previousCoverage: 100,
        threshold: 100,
        missing: 1,
        totalKeys: 2,
      });
      expect(Object.hasOwn(crossed[0] ?? {}, "previousCoverage")).to.equal(
        true,
      );
    } finally {
      await coverageBelowTrigger.deactivate(handle);
    }

    const onStart: JsonObject[] = [];
    const startHandle = await coverageBelowTrigger.activate(
      { workspace: "poll", fireOnStart: true },
      (payload) => onStart.push(payload),
    );
    try {
      expect(onStart).to.have.length(1);
      expect(onStart[0]).to.deep.include({
        workspace: "poll",
        workspaceKind: "added",
        locale: "fr",
        coverage: 50,
        threshold: 100,
        missing: 1,
        totalKeys: 2,
      });
      expect(onStart[0]?.previousCoverage).to.equal(undefined);
      expect(JSON.stringify(onStart[0])).not.to.include("previousCoverage");
    } finally {
      await coverageBelowTrigger.deactivate(startHandle);
    }
  });

  it("module-texts-changed settles baseline and stops cleanly", async () => {
    const emitted: JsonObject[] = [];
    const handle = await moduleTextsChangedTrigger.activate(
      { intervalSeconds: 0 },
      (payload) => emitted.push(payload),
    );
    try {
      handle.settle();
      expect(emitted).to.deep.equal([]);
    } finally {
      await moduleTextsChangedTrigger.deactivate(handle);
    }
  });
});
