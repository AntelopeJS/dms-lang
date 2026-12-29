import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect } from "chai";
import { readJson } from "../utils/json";
import { resolveFlat } from "../utils/resolve";
import { addLocale, createWorkspace } from "../utils/workspaces";
import { useWorkspaceStorage } from "./helpers/api-suite";

const NOT_OBJECTS = ['"hello"', '["a", "b"]', "5", "null", "true"];

describe("[integration] a language file whose root is not an object", () => {
  const storage = useWorkspaceStorage(true);

  it("is read as an empty file, like a file that is not JSON", () => {
    const file = storage.folder("root.json");
    mkdirSync(dirname(file), { recursive: true });
    for (const text of [...NOT_OBJECTS, "{ broken"]) {
      writeFileSync(file, text);
      expect(readJson(file), text).to.deep.equal({});
    }
    writeFileSync(file, '{"a":{"b":"B"},"c":["d"]}');
    expect(readJson(file)).to.deep.equal({ a: { b: "B" }, c: ["d"] });
  });

  it("lists no key of its own in the flat view", () => {
    NOT_OBJECTS.forEach((text, index) => {
      const workspace = `root-${index}`;
      createWorkspace(workspace, { code: "en" });
      addLocale(workspace, { code: "fr" });
      writeFileSync(join(storage.folder(workspace), "en.json"), text);
      writeFileSync(join(storage.folder(workspace), "fr.json"), '{"a":"A"}');
      expect(
        resolveFlat(workspace).rows.map((row) => row.key),
        text,
      ).to.deep.equal(["a"]);
    });
  });
});
