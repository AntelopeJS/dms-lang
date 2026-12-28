import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "chai";
import { getKeyAction } from "../automation/actions/get-key";
import { languageCoverageAction } from "../automation/actions/language-coverage";
import { listWorkspacesAction } from "../automation/actions/list-workspaces";
import { namespaceCoverageAction } from "../automation/actions/namespace-coverage";
import { publicUrlAction } from "../automation/actions/public-url";
import { translateAction } from "../automation/actions/translate";
import { workspaceSummaryAction } from "../automation/actions/workspace-summary";
import { seed, useWorkspaceStorage } from "./helpers/api-suite";
import {
  failureOf,
  objectsField,
  step,
  textField,
  withEditable,
} from "./helpers/automation";

const TIMEOUT_MS = 20_000;
const CHAIN_LENGTH = 10;
const MAX_LINKS = 1000;

function linksTo(key: string, count: number): string {
  return Array.from({ length: count }, () => `@:${key}`).join(" ");
}

describe("[integration] Lang read actions: cases", function () {
  this.timeout(TIMEOUT_MS);
  useWorkspaceStorage(true);

  before(async () => {
    const chain = Object.fromEntries(
      Array.from({ length: CHAIN_LENGTH }, (_, index) => [
        `chain.k${index}`,
        { en: index === CHAIN_LENGTH - 1 ? "end" : `@:chain.k${index + 1}` },
      ]),
    );
    await seed("cases", {
      locales: ["en", "fr"],
      keys: {
        ...chain,
        "a.one": { en: "One", fr: "Un" },
        "b.two": { en: "Two" },
        "b.three": { en: "Three" },
      },
    });
  });

  it("refusals: linked messages deeper than 8, an invalid key path, an unknown language for coverage and for the heatmap", async () => {
    expect(
      await failureOf(
        step(translateAction, {
          workspace: "cases",
          key: "chain.k0",
          locale: "en",
        }),
      ),
    ).to.match(/deeper than 8 .*\(linked_depth\)$/);
    expect(
      await step(translateAction, {
        workspace: "cases",
        key: "chain.k2",
        locale: "en",
      }),
    ).to.deep.include({ text: "end" });
    expect(
      await failureOf(step(getKeyAction, { workspace: "cases", key: "a..b" })),
    ).to.match(/\(invalid_key_path\)$/);
    expect(
      await failureOf(
        step(languageCoverageAction, { workspace: "cases", locale: "it" }),
      ),
    ).to.match(/\(unknown_locale\)$/);
    expect(
      await failureOf(
        step(namespaceCoverageAction, { workspace: "cases", locale: "it" }),
      ),
    ).to.match(/\(unknown_locale\)$/);
  });

  it("linked-count: resolves 1000 linked messages in one text, and refuses more, in one text or through its links", async () => {
    await seed("links", {
      keys: {
        "many.brand": { en: "Acme" },
        "many.most": { en: linksTo("many.brand", MAX_LINKS) },
        "many.over": { en: linksTo("many.brand", MAX_LINKS + 1) },
        "many.top": { en: linksTo("many.middle", 40) },
        "many.middle": { en: linksTo("many.brand", 40) },
      },
    });
    const ask = (key: string) =>
      step(translateAction, { workspace: "links", key, locale: "en" });

    expect(textField(await ask("many.most"), "text")).to.equal(
      Array.from({ length: MAX_LINKS }, () => "Acme").join(" "),
    );
    for (const key of ["many.over", "many.top"])
      expect(await failureOf(ask(key)), key).to.match(
        /more than 1000 .*\(linked_count\)$/,
      );
  });

  it("figures: the base language, the heatmap limit and its order for one language, and the URL template for an empty language", async () => {
    expect(
      await step(languageCoverageAction, { workspace: "cases", locale: "en" }),
    ).to.deep.include({ isBase: true, missing: 0, complete: true });
    const heatmap = await step(namespaceCoverageAction, {
      workspace: "cases",
      locale: "fr",
      limit: 1,
    });
    expect(heatmap).to.deep.include({ total: 3, truncated: true });
    expect(
      objectsField(heatmap, "namespaces").map((row) => row.namespace),
    ).to.deep.equal(["chain"]);
    const url = await step(publicUrlAction, { workspace: "cases" });
    expect(url).to.deep.include({ served: true, servedLocale: "" });
    expect(textField(url, "url")).to.equal(textField(url, "template"));
    expect(textField(url, "template")).to.match(/\/cases\/\{locale\}\.json$/);
  });

  it("editable: the summary and the list say a workspace is editable only where editing is on", async () => {
    const editableKinds = async () =>
      objectsField(await step(listWorkspacesAction, {}), "workspaces")
        .filter(
          (entry) =>
            entry.id === "default" ||
            entry.id === "cases" ||
            entry.id === "modules",
        )
        .map((entry) => [entry.id, entry.editable]);
    expect(await editableKinds()).to.deep.equal([
      ["default", true],
      ["cases", true],
      ["modules", false],
    ]);
    expect(
      await step(workspaceSummaryAction, { workspace: "cases" }),
    ).to.deep.include({ editable: true });
    await withEditable(false, async () => {
      expect(await editableKinds()).to.deep.equal([
        ["default", false],
        ["cases", false],
        ["modules", false],
      ]);
      expect(
        await step(workspaceSummaryAction, { workspace: "cases" }),
      ).to.deep.include({ editable: false });
    });
  });
});

describe("[integration] Lang read actions: translate cases", function () {
  this.timeout(TIMEOUT_MS);
  const storage = useWorkspaceStorage(true);

  it("linked-name: a linked message whose key is a missing parameter shows nothing and lists the parameter", async () => {
    await seed("named", {
      keys: {
        "menu.link": { en: "See @:{section}" },
        "menu.home": { en: "Home" },
      },
    });
    const ask = (params: Record<string, string>) =>
      step(translateAction, {
        workspace: "named",
        key: "menu.link",
        locale: "en",
        params,
      });
    expect(await ask({})).to.deep.include({
      text: "See ",
      missingParams: ["section"],
    });
    expect(await ask({ section: "menu.home" })).to.deep.include({
      text: "See Home",
      missingParams: [],
    });
  });

  it("linked-params: a parameter a linked message lacks is listed with the message's own", async () => {
    await seed("params", {
      keys: { brand: { en: "Hi {name}" }, mail: { en: "@:brand / {other}" } },
    });
    const ask = (params: Record<string, string>) =>
      step(translateAction, {
        workspace: "params",
        key: "mail",
        locale: "en",
        params,
      });
    const none = await ask({});
    expect(none.missingParams).to.have.members(["name", "other"]);
    expect(await ask({ name: "Ann" })).to.deep.include({
      text: "Hi Ann / ",
      missingParams: ["other"],
    });
  });

  it("linked-without-text: a link to a key without a text shows the key, as vue-i18n does", async () => {
    await seed("gone", {
      keys: { gone: { en: "See @:nope.key or @.upper:nope.key" } },
    });
    expect(
      await step(translateAction, {
        workspace: "gone",
        key: "gone",
        locale: "en",
      }),
    ).to.deep.include({ text: "See nope.key or NOPE.KEY", found: true });
  });

  it("list-members: an item of a list is a text, its length is not", async () => {
    await seed("lists", { keys: { hello: { en: "Hello" } } });
    writeFileSync(
      join(storage.folder("lists"), "en.json"),
      '{"list":["a","b"]}',
    );
    const ask = (key: string) =>
      step(translateAction, { workspace: "lists", key, locale: "en" });
    expect(await ask("list.1")).to.deep.include({ text: "b" });
    expect(await failureOf(ask("list.length"))).to.match(/\(missing_text\)$/);
  });

  it("broken-text: a stored text that does not compile fails the step with the compiler's problem", async () => {
    await seed("broken", { keys: { hello: { en: "Hello" } } });
    writeFileSync(
      join(storage.folder("broken"), "en.json"),
      '{"hello":"Hello {name"}',
    );
    expect(
      await failureOf(
        step(translateAction, {
          workspace: "broken",
          key: "hello",
          locale: "en",
        }),
      ),
    ).to.match(
      /the text in "en" is not a valid message \("unterminated_closing_brace"\) \(invalid_message\)$/,
    );
  });
});
