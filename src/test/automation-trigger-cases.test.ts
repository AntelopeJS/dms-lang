import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import { internal } from "@antelopejs/interface-dms-automation";
import { AddFrontendModule } from "@antelopejs/interface-dms/page";
import { expect } from "chai";
import { addLanguageAction } from "../automation/actions/add-language";
import { createWorkspaceAction } from "../automation/actions/create-workspace";
import { importLanguageAction } from "../automation/actions/import-language";
import { setTranslationAction } from "../automation/actions/set-translation";
import { baseTextChangedTrigger } from "../automation/triggers/base-text-changed";
import { coverageBelowTrigger } from "../automation/triggers/coverage-below";
import { languageCompletedTrigger } from "../automation/triggers/language-completed";
import { moduleTextsChangedTrigger } from "../automation/triggers/module-texts-changed";
import { translationsChangedTrigger } from "../automation/triggers/translations-changed";
import { countsBeforeWrite } from "../services/writer";
import { lang } from "./helpers/api";
import { seed, useWorkspaceStorage } from "./helpers/api-suite";
import {
  capture,
  failureOf,
  PROCEDURE_ID,
  PROCEDURE_NAME,
  step,
  withEditable,
} from "./helpers/automation";
import { useProjectFiles } from "./helpers/project";

const TIMEOUT_MS = 30_000;

describe("[integration] trigger cases: the procedure origin and lang.base-text-changed", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);

  it("origin-per-write: two procedures listening each receive every procedure write of one key with the run that made it", async () => {
    await seed("pair", { locales: ["en", "fr"], keys: { k: { en: "K" } } });
    const first = await capture(translationsChangedTrigger, {
      includeAutomationWrites: true,
    });
    const second = await capture(translationsChangedTrigger, {
      includeAutomationWrites: true,
    });
    try {
      for (let index = 0; index < 6; index += 1)
        await step(setTranslationAction, {
          workspace: "pair",
          key: "k",
          locale: "fr",
          text: `K${index}`,
        });
      expect([first.received.length, second.received.length]).to.deep.equal([
        6, 6,
      ]);
      expect(first.origins).to.deep.equal(second.origins);
      expect(
        first.origins.every((origin) => origin?.procedureId === PROCEDURE_ID),
      ).to.equal(true);
      expect(first.received.map((event) => event.deliveryId)).to.deep.equal(
        second.received.map((event) => event.deliveryId),
      );
    } finally {
      await first.stop();
      await second.stop();
    }
  });

  it("base-text: clearing the base gives removed; creation, rename, deletion, base switch and imports fire nothing; procedure writes only when asked; refused writes nothing", async () => {
    await seed("bt", {
      locales: ["en", "fr"],
      keys: { t: { en: "Title", fr: "Titre" } },
    });
    const users = await capture(baseTextChangedTrigger, { workspace: "bt" });
    const all = await capture(baseTextChangedTrigger, {
      workspace: "bt",
      includeAutomationWrites: true,
    });
    try {
      await lang("PUT", "/key", {
        workspace: "bt",
        path: "t",
        values: { en: null },
      });
      expect(
        users.received.map((event) => [event.text, event.removed]),
      ).to.deep.equal([["", true]]);
      await lang("POST", "/key", {
        workspace: "bt",
        path: "u",
        values: { en: "U" },
      });
      await lang("POST", "/key/rename", {
        workspace: "bt",
        path: "u",
        newPath: "v",
      });
      await lang("DELETE", "/key", { workspace: "bt", path: "v" });
      await step(importLanguageAction, {
        workspace: "bt",
        locale: "en",
        messages: { t: "Imported" },
      });
      await lang("POST", "/languages/bt/fr/base");
      expect(users.received).to.have.length(1);
      await step(setTranslationAction, {
        workspace: "bt",
        key: "t",
        locale: "fr",
        text: "Titre 2",
      });
      expect(users.received).to.have.length(1);
      expect(all.received.at(-1)).to.deep.include({
        origin: "automation",
        previousText: "Titre",
        text: "Titre 2",
      });
      await withEditable(false, async () => {
        expect(
          await failureOf(
            step(setTranslationAction, {
              workspace: "bt",
              key: "t",
              locale: "fr",
              text: "X",
            }),
          ),
        ).to.match(/\(read_only\)$/);
      });
      expect(all.received).to.have.length(2);
      expect(all.origins.map((origin) => origin?.procedureId)).to.deep.equal([
        undefined,
        PROCEDURE_ID,
      ]);
    } finally {
      await users.stop();
      await all.stop();
    }
  });
});

describe("[integration] trigger cases: lang.language-completed", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);
  const project = useProjectFiles();

  it("empty-and-module: a language added to an empty workspace does not fire; on the project files a module text counts as present", async () => {
    const watch = await capture(languageCompletedTrigger, {});
    try {
      await step(createWorkspaceAction, { id: "empty", baseLocale: "en" });
      await step(addLanguageAction, { workspace: "empty", code: "fr" });
      expect(watch.received).to.deep.equal([]);
      project.reset();
      project.put("app-en-GB.json", {
        shop: { title: "Shop", pay: "Pay" },
        dms_lang: { title: "Ours" },
      });
      project.put("app-fr-FR.json", { shop: { title: "Boutique" } });
      await step(setTranslationAction, {
        workspace: "default",
        key: "shop.pay",
        locale: "fr",
        text: "Payer",
      });
      expect(
        watch.received.map((event) => [event.workspace, event.locale]),
      ).to.deep.equal([["default", "fr"]]);
    } finally {
      await watch.stop();
    }
  });

  it("before-counts: figures are read before a write only while a language-completed trigger listens", async () => {
    await seed("counts", { locales: ["en", "fr"] });
    expect(countsBeforeWrite("counts", {})).to.equal(undefined);
    const watch = await capture(languageCompletedTrigger, {});
    try {
      expect(countsBeforeWrite("counts", {})).to.not.equal(undefined);
      expect(countsBeforeWrite("counts", { dryRun: true })).to.equal(undefined);
    } finally {
      await watch.stop();
    }
    expect(countsBeforeWrite("counts", {})).to.equal(undefined);
  });
});

describe("[integration] trigger cases: pollers", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);
  const project = useProjectFiles();
  let directory = "";
  before(() => {
    directory = mkdtempSync(join(tmpdir(), "dms-lang-module-cases-"));
  });
  after(() => rmSync(directory, { recursive: true, force: true }));

  it("coverage-forgets-deleted: a watched workspace deleted then created again starts a new baseline", async () => {
    await seed("gone", {
      locales: ["en", "fr"],
      keys: { a: { en: "A", fr: "Ah" } },
    });
    const watch = await capture(coverageBelowTrigger, { workspace: "gone" });
    try {
      await lang("DELETE", "/workspace", { id: "gone" });
      watch.handle.poll();
      await seed("gone", { locales: ["en", "fr"], keys: { a: { en: "A" } } });
      watch.handle.poll();
      expect(watch.received).to.deep.equal([]);
      await lang("PUT", "/key", {
        workspace: "gone",
        path: "a",
        values: { fr: "Ah" },
      });
      watch.handle.poll();
      await lang("POST", "/key", {
        workspace: "gone",
        path: "b",
        values: { en: "B" },
      });
      watch.handle.poll();
      expect(
        watch.received.map((event) => [event.previousCoverage, event.coverage]),
      ).to.deep.equal([[100, 50]]);
    } finally {
      await watch.stop();
    }
  });

  it("module-filters: keyPrefix keeps only matching keys; a changed module text the project overrides is in overriddenChanged", async () => {
    project.reset();
    const locales = join(directory, "i18n", "locales");
    mkdirSync(locales, { recursive: true });
    const file = join(locales, "cases-en-GB.json");
    writeFileSync(
      file,
      JSON.stringify({ cases: { a: "A", b: "B" }, other: { c: "C" } }),
    );
    await AddFrontendModule({
      name: "dms-lang-test-cases",
      sourcePath: directory,
      renderer: { name: "vue", version: "3" },
      priority: 10,
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    project.put("app-en-GB.json", { cases: { a: "Ours" } });
    const prefixed = await capture(moduleTextsChangedTrigger, {
      intervalSeconds: 0,
      keyPrefix: "cases",
    });
    try {
      prefixed.handle.settle();
      writeFileSync(
        file,
        JSON.stringify({ cases: { a: "A", b: "B" }, other: { c: "C2" } }),
      );
      prefixed.handle.settle();
      expect(prefixed.received).to.deep.equal([]);
      writeFileSync(
        file,
        JSON.stringify({ cases: { a: "A2", b: "B2" }, other: { c: "C2" } }),
      );
      prefixed.handle.settle();
      expect(prefixed.received).to.have.length(1);
      expect(prefixed.received[0]).to.deep.include({
        keysChanged: ["cases.a", "cases.b"],
        overriddenChanged: ["cases.a"],
        keyCount: 2,
      });
    } finally {
      await prefixed.stop();
    }
  });
});

describe("[integration] trigger cases: lang.module-texts-changed waits for quiet files", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);
  let directory = "";
  before(() => {
    directory = mkdtempSync(join(tmpdir(), "dms-lang-module-quiet-"));
  });
  after(() => rmSync(directory, { recursive: true, force: true }));

  it("module-quiet: files still changing after the poll that saw them fire once, five seconds after the last change", async () => {
    const locales = join(directory, "i18n", "locales");
    mkdirSync(locales, { recursive: true });
    const write = (quiet: Record<string, string>) =>
      writeFileSync(
        join(locales, "quiet-en-GB.json"),
        JSON.stringify({ quiet }),
      );
    write({ a: "A" });
    await AddFrontendModule({
      name: "dms-lang-test-quiet",
      sourcePath: directory,
      renderer: { name: "vue", version: "3" },
      priority: 10,
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const watch = await capture(moduleTextsChangedTrigger, {
      intervalSeconds: 60,
    });
    try {
      mock.timers.tick(5000);
      write({ a: "Aa" });
      mock.timers.tick(55_000);
      mock.timers.tick(4000);
      write({ a: "Aa", b: "Bbb" });
      mock.timers.tick(1000);
      expect(watch.received).to.deep.equal([]);
      mock.timers.tick(5000);
      expect(watch.received).to.have.length(1);
      expect(watch.received[0]).to.deep.include({
        keysAdded: ["quiet.b"],
        keysChanged: ["quiet.a"],
      });
      mock.timers.tick(120_000);
      expect(watch.received).to.have.length(1);
    } finally {
      await watch.stop();
      mock.timers.reset();
    }
  });
});

describe("[integration] trigger cases: lang.module-texts-changed origin", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);
  let directory = "";
  before(() => {
    directory = mkdtempSync(join(tmpdir(), "dms-lang-module-origin-"));
  });
  after(() => rmSync(directory, { recursive: true, force: true }));

  it("module-origin: a module a procedure step registers starts a run caused by that step, even when a later change re-arms the window; the next window starts uncaused", async () => {
    const watch = await capture(moduleTextsChangedTrigger, {
      intervalSeconds: 0,
    });
    const register = (name: string) =>
      AddFrontendModule({
        name,
        sourcePath: directory,
        renderer: { name: "vue", version: "3" },
        priority: 10,
      });
    const settled = async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      watch.handle.settle();
    };
    const origin = {
      procedureId: PROCEDURE_ID,
      procedureName: PROCEDURE_NAME,
      runId: "run-module",
      chain: [],
    };
    try {
      watch.handle.settle();
      await internal.RunAsProcedureOrigin(origin, () =>
        register("dms-lang-test-by-step"),
      );
      await register("dms-lang-test-after-step");
      await settled();
      await register("dms-lang-test-no-step");
      await settled();
      expect(watch.received).to.have.length(2);
      expect(watch.received[0]?.modulesAdded).to.have.members([
        "dms-lang-test-by-step",
        "dms-lang-test-after-step",
      ]);
      expect(watch.received[1]?.modulesAdded).to.deep.equal([
        "dms-lang-test-no-step",
      ]);
      expect(watch.origins).to.deep.equal([origin, undefined]);
    } finally {
      await watch.stop();
    }
  });
});

describe("[integration] trigger cases: a write seen through what it leaves behind", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);
  const project = useProjectFiles();

  it("rename-out-of-prefix: a key renamed out of the watched prefix fires, a rename outside it does not", async () => {
    await seed("moves", { keys: { "cart.a": { en: "A" } } });
    const watch = await capture(translationsChangedTrigger, {
      workspace: "moves",
      keyPrefix: "cart",
    });
    try {
      await lang("POST", "/key/rename", {
        workspace: "moves",
        path: "cart.a",
        newPath: "basket.a",
      });
      await lang("POST", "/key/rename", {
        workspace: "moves",
        path: "basket.a",
        newPath: "basket.b",
      });
      expect(
        watch.received.map((event) => [event.previousKey, event.keys]),
      ).to.deep.equal([["cart.a", ["basket.a"]]]);
    } finally {
      await watch.stop();
    }
  });

  it("base-text-two-files: clearing a text or removing an override reports the text another project file then shows, and nothing when it is the same", async () => {
    project.reset();
    project.put("app-crm-en-GB.json", {
      shop: { title: "Store", pay: "Pay {price}" },
      dms_lang: { title: "First" },
    });
    project.put("app-en-GB.json", {
      shop: { title: "Shop", pay: "Pay {price}" },
      dms_lang: { title: "Second" },
    });
    const watch = await capture(baseTextChangedTrigger, {
      workspace: "default",
    });
    try {
      for (const path of ["shop.title", "shop.pay"])
        await lang("PUT", "/key", {
          workspace: "default",
          path,
          values: { en: null },
        });
      await lang("DELETE", "/key/override", {
        workspace: "default",
        path: "dms_lang.title",
      });
      expect(
        watch.received.map((event) => [
          event.key,
          event.previousText,
          event.text,
          event.removed,
        ]),
      ).to.deep.equal([
        ["shop.title", "Shop", "Store", false],
        ["dms_lang.title", "Second", "First", false],
      ]);
    } finally {
      await watch.stop();
    }
  });

  it("override-not-there: removing the override of a key the project does not override fires nothing, and a language named twice counts once", async () => {
    project.reset();
    project.put("app-fr-FR.json", { dms_lang: { title: "Les nôtres" } });
    const watch = await capture(translationsChangedTrigger, {
      workspace: "default",
    });
    try {
      for (const locales of [["en"], ["fr", "FR"]])
        await lang("DELETE", "/key/override", {
          workspace: "default",
          path: "dms_lang.title",
          locales,
        });
      expect(watch.received.map((event) => event.locales)).to.deep.equal([
        ["fr"],
      ]);
    } finally {
      await watch.stop();
    }
  });

  it("completion-by-removal: removing the only language that holds a key completes the languages that lacked it", async () => {
    await seed("drop", {
      locales: ["en", "fr", "de"],
      keys: { a: { en: "A", fr: "Ah" }, only: { de: "Nur" } },
    });
    const watch = await capture(languageCompletedTrigger, {
      workspace: "drop",
    });
    try {
      await lang("DELETE", "/languages/drop/de");
      expect(
        watch.received.map((event) => [
          event.locale,
          event.operation,
          event.totalKeys,
        ]),
      ).to.deep.equal([["fr", "language-removed", 1]]);
    } finally {
      await watch.stop();
    }
  });
});
