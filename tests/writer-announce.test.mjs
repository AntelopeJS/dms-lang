import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ImplementInterface } from "@antelopejs/interface-core";
import { PublishMessage } from "@antelopejs/interface-dms/realtime";
import { changeChannel } from "../dist/automation/events.js";
import { createKeyService, renameKeyService } from "../dist/services/keys.js";
import {
  createWorkspaceService,
  renameWorkspaceService,
} from "../dist/services/workspaces.js";
import { setTranslationConfig } from "../dist/utils/config.js";

/** @type {import("../dist/services/writer.js").AutomationWriter} */
const AUTOMATION_WRITER = {
  kind: "automation",
  procedureId: "proc-1",
  runId: "run-1",
  nodeId: "node-1",
};

void test("workspace rename publishes realtime messages for both the old and new workspace ids", () => {
  const directory = mkdtempSync(join(tmpdir(), "dms-lang-announce-"));
  setTranslationConfig({ workspacesDir: directory, editable: true });

  /** @type {Array<{ topic: string, type: string, payload: unknown }>} */
  const published = [];
  /** @type {import("../dist/automation/events.js").LangChange[]} */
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
    createWorkspaceService(
      { id: "old-ws", locale: { code: "en" } },
      AUTOMATION_WRITER,
    );
    published.length = 0;
    changes.length = 0;

    renameWorkspaceService(
      { id: "old-ws", newId: "new-ws" },
      AUTOMATION_WRITER,
    );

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
      AUTOMATION_WRITER,
    );
    renameKeyService(
      { workspace: "new-ws", path: "a.one", newPath: "a.two" },
      AUTOMATION_WRITER,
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
    renameWorkspaceService(
      { id: "new-ws", newId: "dry-ws" },
      AUTOMATION_WRITER,
      { dryRun: true },
    );
    assert.deepEqual(published, []);
    assert.deepEqual(changes, []);
  } finally {
    unsub();
    rmSync(directory, { recursive: true, force: true });
  }
});
