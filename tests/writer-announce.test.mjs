import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const REPOSITORY = fileURLToPath(new URL("..", import.meta.url));

const ANNOUNCE_SCRIPT = `
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { ImplementInterface } = require("@antelopejs/interface-core");
const { PublishMessage } = require("@antelopejs/interface-dms/realtime");
const { changeChannel } = require("./dist/automation/events.js");
const { createKeyService, renameKeyService } = require("./dist/services/keys.js");
const {
  createWorkspaceService,
  renameWorkspaceService,
} = require("./dist/services/workspaces.js");
const { setTranslationConfig } = require("./dist/utils/config.js");

const writer = {
  kind: "automation",
  procedureId: "proc-1",
  runId: "run-1",
  nodeId: "node-1",
};

const directory = mkdtempSync(join(tmpdir(), "dms-lang-announce-"));
setTranslationConfig({ workspacesDir: directory, editable: true });

const published = [];
const changes = [];
ImplementInterface(
  { PublishMessage },
  {
    PublishMessage: async (topic, type, options) => {
      published.push({ topic, type, payload: options?.payload });
    },
  },
);
const unsub = changeChannel.subscribe((change) => changes.push(change));

try {
  createWorkspaceService({ id: "old-ws", locale: { code: "en" } }, writer);
  published.length = 0;
  changes.length = 0;

  renameWorkspaceService({ id: "old-ws", newId: "new-ws" }, writer);
  assert.deepEqual(
    published.map((entry) => [entry.topic, entry.type, entry.payload]),
    [
      ["dms-lang.translations", "changed", { workspace: "old-ws" }],
      ["dms-lang.translations", "changed", { workspace: "new-ws" }],
    ],
  );
  assert.equal(changes.length, 1);
  assert.equal(changes[0]?.operation, "workspace-renamed");
  assert.equal(changes[0]?.workspace, "new-ws");
  assert.equal(changes[0]?.previousWorkspace, "old-ws");

  published.length = 0;
  changes.length = 0;
  createKeyService(
    { workspace: "new-ws", path: "a.one", values: { en: "One" } },
    writer,
  );
  renameKeyService(
    { workspace: "new-ws", path: "a.one", newPath: "a.two" },
    writer,
  );
  assert.deepEqual(
    published.map((entry) => entry.payload),
    [
      { workspace: "new-ws", keys: ["a.one"] },
      { workspace: "new-ws", keys: ["a.one", "a.two"] },
    ],
  );

  published.length = 0;
  changes.length = 0;
  renameWorkspaceService({ id: "new-ws", newId: "dry-ws" }, writer, {
    dryRun: true,
  });
  assert.deepEqual(published, []);
  assert.deepEqual(changes, []);
  process.stdout.write("ok");
} finally {
  unsub();
  rmSync(directory, { recursive: true, force: true });
}
`;

void test("workspace rename publishes realtime messages for both the old and new workspace ids", () => {
  const run = spawnSync(process.execPath, ["-e", ANNOUNCE_SCRIPT], {
    cwd: REPOSITORY,
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, "ok", run.stderr);
});
