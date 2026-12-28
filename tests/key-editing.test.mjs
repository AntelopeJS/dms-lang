/**
 * @packageDocumentation
 * The matrix's cells and the key panel: a text typed in one and saved in the other.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { vue } from "./helpers/frontend-runtime.mjs";
import {
  LOCALES,
  MATRIX,
  drawer,
  goTo,
  mountSetup,
  server,
  settle,
  toasts,
} from "./helpers/pages.mjs";

const { useWorkspaceFlat } =
  await import("../frontend-vue/app/composables/translation/useWorkspaceFlat.ts");
const { useI18nWorkspaces } =
  await import("../frontend-vue/app/composables/translation/useI18nWorkspaces.ts");
const { useCellSaves } =
  await import("../frontend-vue/app/build/composables/useCellSaves.ts");
const { useCellEditor } =
  await import("../frontend-vue/app/build/composables/useCellEditor.ts");
const { useKeyPanel } =
  await import("../frontend-vue/app/build/composables/useKeyPanel.ts");

/** The matrix's cell editor and key panel, over the server's texts. */
async function openMatrix() {
  /** @type {{ previous: () => void, next: () => void }[]} */
  const headers = [];
  const matrix = await mountSetup(
    MATRIX,
    () => {
      const { flat, reload } = useWorkspaceFlat();
      const { selectedWorkspace } = useI18nWorkspaces();
      /** @param {string} key */
      const find = (key) => flat.value.rows.find((row) => row.key === key);
      const saves = useCellSaves(
        ({ key }) => find(key),
        () => {},
      );
      const panel = useKeyPanel({
        keys: () => flat.value.rows.map((row) => row.key),
        editable: () => true,
        manageKeys: () => true,
        canOverride: () => false,
        onOverride() {},
        onKeep: (holds) => saves.hold(holds),
      });
      const editor = useCellEditor({
        saves,
        panel,
        workspace: selectedWorkspace,
        baseLocale: () => "en",
        locales: () => LOCALES,
        canEdit: () => true,
        shownValue: (key, code) =>
          saves.shownValue(
            { workspace: "shop", key, code },
            String(find(key)?.values[code] ?? ""),
          ),
        targetOf: () => null,
        onStart() {},
        onMoveEnd() {},
      });
      return { saves, editor, reload };
    },
    () =>
      drawer.value &&
      vue.h(drawer.value.component, {
        ...drawer.value.props,
        /** @param {(typeof headers)[number]} shown */
        onHeader: (shown) => headers.push(shown),
      }),
  );
  return {
    ...matrix,
    /** Types a French text in the panel. @param {string} text */
    typeInPanel: async (text) => {
      matrix.ui
        .propsOf("UTextarea")
        .find((props) => props.id?.endsWith("-fr"))
        ?.["onUpdate:modelValue"]?.(text);
      await settle();
    },
    /** @param {"previous" | "next"} way */
    step: async (way) => {
      headers.at(-1)?.[way]();
      await settle();
    },
    closePanel: () => goTo(MATRIX),
  };
}

void test("a text handed over by a cell does not come back once the panel saved another", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.one", "fr");
  await matrix.editor.openFromCell("a.one", "fr", "foo");
  await settle();
  await matrix.typeInPanel("bar");
  await matrix.step("next");
  assert.equal(server.texts["a.one"].fr, "bar");
  await matrix.step("previous");
  await matrix.closePanel();
  assert.equal(server.texts["a.one"].fr, "bar");
});

const FRENCH_TWO = { workspace: "shop", key: "a.two", code: "fr" };

void test("a text handed over by a cell stays in conflict with the one saved elsewhere since", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.texts["a.two"].fr = "Theirs";
  await matrix.reload();
  await matrix.editor.openFromCell("a.two", "fr", "Mine");
  await settle();
  await matrix.closePanel();
  assert.equal(server.texts["a.two"].fr, "Theirs");
  const failure = matrix.saves.failureOf(FRENCH_TWO);
  assert.equal(failure?.draft, "Mine");
  assert.equal(failure.isConflict, true);
});

void test("a cell refused as a conflict is still one in the panel", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.texts["a.two"].fr = "Theirs";
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  await matrix.editor.openKey("a.two", "fr");
  await settle();
  await matrix.closePanel();
  assert.equal(server.texts["a.two"].fr, "Theirs");
});

void test("a cell typed back to its stored text drops the text that could not be saved", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.failNext = true;
  await matrix.editor.commitCell("a.two", "fr", "stay", "Two!");
  await settle();
  assert.equal(matrix.saves.failureOf(FRENCH_TWO)?.draft, "Two!");
  matrix.editor.startEdit("a.two", "fr");
  await matrix.editor.commitCell("a.two", "fr", "stay", "Deux");
  assert.equal(matrix.saves.failureOf(FRENCH_TWO), undefined);
  assert.equal(matrix.saves.hasUnsaved.value, false);
});

const FRENCH_ONE = { workspace: "shop", key: "a.one", code: "fr" };

void test("passing through a cell in conflict keeps the text saved elsewhere", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.texts["a.two"].fr = "Theirs";
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  matrix.editor.startEdit("a.two", "fr");
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  matrix.editor.startEdit("a.two", "fr");
  matrix.editor.leaveEditing();
  await settle();
  assert.equal(server.texts["a.two"].fr, "Theirs");
  assert.equal(matrix.saves.failureOf(FRENCH_TWO)?.isConflict, true);
});

void test("a cell in conflict saves the text typed over it", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.texts["a.two"].fr = "Theirs";
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  matrix.editor.startEdit("a.two", "fr");
  await matrix.editor.commitCell("a.two", "fr", "stay", "Both");
  await settle();
  assert.equal(server.texts["a.two"].fr, "Both");
});

void test("a text escaped but still refused stays in conflict with the one saved elsewhere since", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mail @ {a b}");
  matrix.editor.escapeFailure("a.two", "fr");
  server.texts["a.two"].fr = "Theirs";
  matrix.editor.startEdit("a.two", "fr");
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  assert.equal(server.texts["a.two"].fr, "Theirs");
  assert.equal(matrix.saves.failureOf(FRENCH_TWO)?.isConflict, true);
});

void test("escaping a text in conflict does not save it over the other", async () => {
  const matrix = await openMatrix();
  server.texts["a.two"].fr = "Theirs";
  await matrix.reload();
  matrix.saves.hold([
    {
      ...FRENCH_TWO,
      draft: "Mail @",
      message: "conflict",
      isConflict: true,
      expected: "Theirs",
      start: "Deux",
    },
  ]);
  matrix.editor.escapeFailure("a.two", "fr");
  await settle();
  assert.equal(server.texts["a.two"].fr, "Theirs");
  const failure = matrix.saves.failureOf(FRENCH_TWO);
  assert.equal(failure?.draft, "Mail {'@'}");
  assert.equal(failure.isConflict, true);
});

void test("a text typed on a key deleted elsewhere is offered in a toast, not kept unsaved", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  delete server.texts["a.two"];
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  assert.equal(matrix.saves.hasUnsaved.value, false);
  assert.deepEqual(
    toasts.flatMap(({ actions = [] }) => actions.map(({ label }) => label)),
    ["dms_lang.queue.copy_draft"],
  );
});

void test("a text that could not be saved is offered in a toast once its key is deleted elsewhere", async () => {
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.failNext = true;
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  delete server.texts["a.two"];
  await matrix.reload();
  await settle();
  assert.equal(matrix.saves.hasUnsaved.value, false);
  assert.equal(toasts[0]?.title, 'dms_lang.queue.deleted_title{"key":"a.two"}');
});

void test("a text that could not be saved waits in its workspace while another one shows", async () => {
  server.workspaces.blog = { kind: "added", editable: true };
  const matrix = await openMatrix();
  matrix.editor.startEdit("a.two", "fr");
  server.failNext = true;
  await matrix.editor.commitCell("a.two", "fr", "stay", "Mine");
  await settle();
  const texts = server.texts;
  server.texts = { "b.other": { en: "Other" } };
  await goTo("/modules/lang/translations?workspace=blog");
  await settle();
  server.texts = texts;
  await goTo(MATRIX);
  await settle();
  assert.equal(matrix.saves.failureOf(FRENCH_TWO)?.draft, "Mine");
  assert.deepEqual(toasts, []);
});

/**
 * Types B, C then B in a cell before the first answer, `refused` being the
 * place of the write the server refuses.
 *
 * @param {number} refused
 */
async function typeBackAndForth(refused) {
  const matrix = await openMatrix();
  /** @type {PromiseWithResolvers<void>} */
  const { promise, resolve } = Promise.withResolvers();
  server.hold = promise;
  server.failAt = refused;
  for (const text of ["B", "C", "B"]) {
    matrix.editor.startEdit("a.one", "fr");
    await matrix.editor.commitCell("a.one", "fr", "stay", text);
  }
  resolve();
  await settle();
  return matrix;
}

void test("a text typed again after another says Not saved when its last write is refused", async () => {
  const { saves } = await typeBackAndForth(3);
  assert.equal(server.texts["a.one"].fr, "C");
  assert.equal(saves.stateOf(FRENCH_ONE), "error");
  assert.equal(saves.failureOf(FRENCH_ONE)?.draft, "B");
});

void test("a text typed again after another is saved when only its first write is refused", async () => {
  const { saves } = await typeBackAndForth(1);
  assert.equal(server.texts["a.one"].fr, "B");
  assert.equal(saves.stateOf(FRENCH_ONE), "saved");
  assert.equal(saves.hasUnsaved.value, false);
});
