import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "chai";
import { resolveFlat, resolveRow } from "../utils/resolve";
import { useWorkspaceStorage } from "./helpers/api-suite";

const WORKSPACE = "clash";

describe("[integration] a key that is a namespace in one language file and a text in another", () => {
  const storage = useWorkspaceStorage(true);

  before(() => {
    const folder = storage.folder(WORKSPACE);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, "en.json"),
      '{"a":{"x":"X"},"b":["p","q"],"c":"C"}',
    );
    writeFileSync(join(folder, "fr.json"), '{"a":"A","b":"B","c":"C"}');
    writeFileSync(
      join(folder, ".workspace.json"),
      JSON.stringify({
        defaultLocale: "en",
        locales: [{ code: "en" }, { code: "fr" }],
      }),
    );
  });

  it("holds a text or nothing in each value of the flat view", () => {
    expect(resolveFlat(WORKSPACE).rows.map((row) => row.key)).to.deep.equal([
      "a",
      "b",
      "c",
    ]);
    expect(resolveRow(WORKSPACE, "a")?.values).to.deep.equal({
      en: undefined,
      fr: "A",
    });
    expect(resolveRow(WORKSPACE, "b")?.values).to.deep.equal({
      en: undefined,
      fr: "B",
    });
    expect(resolveRow(WORKSPACE, "c")?.values).to.deep.equal({
      en: "C",
      fr: "C",
    });
  });

  it("counts the language that holds no text for the key as missing it", () => {
    const flat = resolveFlat(WORKSPACE);
    expect(flat.localeMissing).to.deep.equal({ en: 2, fr: 0 });
    expect(flat.baseMissing).to.equal(2);
    expect(flat.incompleteKeys).to.equal(0);
  });
});
