import { spawnSync } from "node:child_process";
import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "chai";
import { writeJson } from "../utils/json";
import { folderContents, readJson, readText } from "./helpers/files";

const JSON_MODULE = join(__dirname, "../utils/json.js");
/** Adds a text to a language file and prints how the write ended. */
const REWRITE = `
const { readJson, writeJson } = require(process.argv[1]);
const file = process.argv[2];
try {
  writeJson(file, { ...readJson(file), added: "New" });
  console.log("written");
} catch (error) {
  console.log(error.code);
}`;
/** Runs node with files limited to 100 blocks, as a disk that fills up. */
const LIMITED_NODE = 'ulimit -f 100 && exec "$0" -e "$@"';

describe("[unit] a language file is replaced in one step", () => {
  let folder: string;

  before(function () {
    if (process.platform === "win32") this.skip();
  });

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "dms-lang-writes-"));
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("keeps the file whole when the disk refuses the write half way", () => {
    const file = join(folder, "en.json");
    const texts = Object.fromEntries(
      Array.from({ length: 12_000 }, (_, i) => [`key_${i}`, `Text ${i}`]),
    );
    writeFileSync(file, `${JSON.stringify(texts, null, "\t")}\n`);
    const { length } = readText(file);
    const { stdout } = spawnSync(
      "sh",
      ["-c", LIMITED_NODE, process.execPath, REWRITE, JSON_MODULE, file],
      { encoding: "utf-8" },
    );
    expect(stdout.trim()).to.equal("EFBIG");
    expect(readText(file)).to.have.lengthOf(length);
    expect(Object.keys(folderContents(folder))).to.deep.equal(["en.json"]);
  });

  it("keeps a linked file linked, with its rights", () => {
    const shared = join(folder, "shared.json");
    const link = join(folder, "en.json");
    writeFileSync(shared, "{}\n");
    chmodSync(shared, 0o664);
    symlinkSync(shared, link);
    writeJson(link, { title: "Hello" });
    expect(lstatSync(link).isSymbolicLink()).to.equal(true);
    expect(readJson(shared)).to.deep.equal({ title: "Hello" });
    expect(statSync(shared).mode & 0o777).to.equal(0o664);
  });

  it("refuses a file made read-only", function () {
    if (process.getuid?.() === 0) this.skip();
    const file = join(folder, "en.json");
    writeFileSync(file, "{}\n");
    chmodSync(file, 0o444);
    expect(() => writeJson(file, { title: "Hello" })).to.throw("EACCES");
    expect(readText(file)).to.equal("{}\n");
  });
});
