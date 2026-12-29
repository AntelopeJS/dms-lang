import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "chai";
import type { CustomButton } from "@antelopejs/interface-dms/base/types/custom-button";
import {
  createWorkspaceAction,
  manageKeysAction,
  manageLanguagesAction,
} from "../pages/actions";
import {
  addKeyButton,
  addLanguageButton,
  DOWNLOAD_LANGUAGE_BUTTON,
  newWorkspaceButton,
  OPEN_MATRIX_BUTTON,
  OPEN_MISSING_IN_MATRIX_BUTTON,
} from "../pages/header-actions";
import {
  getTranslationConfig,
  setTranslationConfig,
  type TranslationConfig,
} from "../utils/config";
import { addLocale, createWorkspace } from "../utils/workspaces";

const HIDDEN = { hidden: true };

function availabilityOf(
  button: CustomButton,
  workspace?: string,
  locale?: string,
) {
  const query: Record<string, string> = {};
  if (workspace !== undefined) query.workspace = workspace;
  if (locale !== undefined) query.locale = locale;
  return button.availability?.({ tenantId: "", user: undefined, query });
}

describe("[unit] header action availability", () => {
  let directory: string;
  let previous: TranslationConfig | undefined;

  before(() => {
    try {
      previous = getTranslationConfig();
    } catch {
      previous = undefined;
    }
    directory = mkdtempSync(join(tmpdir(), "dms-lang-header-"));
    setTranslationConfig({ workspacesDir: directory, editable: true });
    createWorkspace("shop", { code: "en-GB" });
    addLocale("shop", { code: "fr-FR" });
  });

  after(() => {
    if (previous) setTranslationConfig(previous);
    rmSync(directory, { recursive: true, force: true });
  });

  it("checks workspace kind, existence and server editability for write buttons", async () => {
    const addKey = addKeyButton(manageKeysAction);
    const addLang = addLanguageButton(manageLanguagesAction);
    const newWs = newWorkspaceButton(createWorkspaceAction);

    expect(await availabilityOf(addKey, "default")).to.equal(undefined);
    expect(await availabilityOf(addKey, "SHOP")).to.equal(undefined);
    expect(await availabilityOf(addKey, "modules")).to.deep.equal(HIDDEN);
    expect(await availabilityOf(addKey, "missing")).to.deep.equal(HIDDEN);

    expect(await availabilityOf(addLang, "default")).to.deep.equal(HIDDEN);
    expect(await availabilityOf(addLang, "shop")).to.equal(undefined);
    expect(await availabilityOf(addLang, "modules")).to.deep.equal(HIDDEN);
    expect(await availabilityOf(addLang, "missing")).to.deep.equal(HIDDEN);

    expect(await availabilityOf(newWs)).to.equal(undefined);

    setTranslationConfig({ workspacesDir: directory, editable: false });
    try {
      expect(await availabilityOf(addKey, "default")).to.deep.equal(HIDDEN);
      expect(await availabilityOf(addKey, "shop")).to.deep.equal(HIDDEN);
      expect(await availabilityOf(addLang, "shop")).to.deep.equal(HIDDEN);
      expect(await availabilityOf(newWs)).to.deep.equal(HIDDEN);
    } finally {
      setTranslationConfig({ workspacesDir: directory, editable: true });
    }
  });

  it("resolves URL locale against the workspace for queue buttons and hides unknown workspaces", async () => {
    expect(
      await availabilityOf(OPEN_MISSING_IN_MATRIX_BUTTON, "shop", "fr-fr"),
    ).to.equal(undefined);
    expect(
      await availabilityOf(OPEN_MATRIX_BUTTON, "shop", "fr-fr"),
    ).to.deep.equal(HIDDEN);

    expect(
      await availabilityOf(OPEN_MISSING_IN_MATRIX_BUTTON, "shop", "en-GB"),
    ).to.deep.equal(HIDDEN);
    expect(await availabilityOf(OPEN_MATRIX_BUTTON, "shop", "en-GB")).to.equal(
      undefined,
    );

    expect(
      await availabilityOf(DOWNLOAD_LANGUAGE_BUTTON, "shop", "en-GB"),
    ).to.equal(undefined);
    expect(
      await availabilityOf(DOWNLOAD_LANGUAGE_BUTTON, "shop", "de"),
    ).to.deep.equal(HIDDEN);
    expect(
      await availabilityOf(DOWNLOAD_LANGUAGE_BUTTON, "missing", "en-GB"),
    ).to.deep.equal(HIDDEN);
    expect(
      await availabilityOf(OPEN_MISSING_IN_MATRIX_BUTTON, "missing", "fr-FR"),
    ).to.deep.equal(HIDDEN);
  });
});
