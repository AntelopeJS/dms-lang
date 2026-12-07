import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPOSITORY = fileURLToPath(new URL("..", import.meta.url));
const AUTOMATION_INTERFACE = "@antelopejs/interface-dms-automation";

const WITHOUT_AUTOMATION_INTERFACE = `
const Module = require("node:module");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === ${JSON.stringify(AUTOMATION_INTERFACE)})
    throw Object.assign(new Error("Cannot find module '" + request + "'"), { code: "MODULE_NOT_FOUND" });
  return resolve.call(this, request, ...rest);
};
require("./dist/index.js");
const automation = require("./dist/automation/index.js");
automation
  .registerAutomationNodes()
  .then(() => automation.unregisterAutomationNodes())
  .then(() => process.stdout.write("started and stopped"));
`;

void test("the built module loads, registers and unregisters its automation nodes in a project without the automation interface package", () => {
  const run = spawnSync(
    process.execPath,
    ["-e", WITHOUT_AUTOMATION_INTERFACE],
    {
      cwd: REPOSITORY,
      encoding: "utf8",
    },
  );
  assert.equal(run.stdout, "started and stopped", run.stderr);
});
