/**
 * @packageDocumentation
 * The translation queue: what a save, a Retry and a language switch keep, and its last page.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { vue } from "./helpers/frontend-runtime.mjs";
import {
  failures,
  goTo,
  mountSetup,
  queueUrl,
  server,
  settle,
} from "./helpers/pages.mjs";

const { useQueueSession } =
  await import("../frontend-vue/app/composables/translation/useQueueSession.ts");
const { useQueueEditing } =
  await import("../frontend-vue/app/build/composables/useQueueEditing.ts");
const { useQueueSave } =
  await import("../frontend-vue/app/build/composables/useQueueSave.ts");
const { provideQueue } =
  await import("../frontend-vue/app/build/composables/useQueueContext.ts");
const { default: QueueDone } =
  await import("../frontend-vue/app/build/components/queue/QueueDone.vue");

/**
 * The queue of a language: its session, its editing and its saves.
 *
 * @param {string} [url]
 * @param {(session: ReturnType<typeof useQueueSession>) => import("vue").VNode | null} [render]
 */
function openQueue(url = queueUrl("fr"), render = () => null) {
  return mountSetup(
    url,
    () => {
      const session = useQueueSession(4);
      const editing = useQueueEditing(session);
      const languageName = vue.computed(() => session.locale.value);
      const save = useQueueSave(session, editing, languageName);
      provideQueue({
        session,
        editing,
        save,
        languageName,
        nameOf: (code) => code,
        skip() {},
      });
      return { session, editing, save };
    },
    ({ session }) => render(session),
  );
}

void test("Retry saves a text in the language it was typed in, whatever language shows", async () => {
  const { editing, save } = await openQueue();
  editing.draft.value = "Un";
  server.failNext = true;
  await save.save();
  await goTo(queueUrl("de"));
  failures[0].actions?.[0].onSelect();
  await settle();
  assert.deepEqual(server.texts["a.one"], { en: "One", fr: "Un" });
});

void test("a save that lands after a language switch settles its own draft and not the queue shown", async () => {
  const { session, editing, save } = await openQueue();
  /** @type {PromiseWithResolvers<void>} */
  const { promise, resolve } = Promise.withResolvers();
  server.hold = promise;
  editing.draft.value = "Un";
  const saving = save.save();
  await goTo(queueUrl("de"));
  resolve();
  await saving;
  assert.equal(session.current.value?.key, "a.one");
  assert.equal(session.pending.value.length, 2);
  assert.equal(session.drafts.count.value, 0);
});

void test("the queue checks a text against the base text an installed module gives", async () => {
  server.texts = { "dms.save": {} };
  server.inherited = { "dms.save": { en: "Save {name}" } };
  const { editing } = await openQueue();
  editing.draft.value = "Sauver";
  assert.equal(editing.baseText.value, "Save {name}");
  assert.deepEqual(
    editing.issues.value.map((issue) => issue.kind),
    ["missing"],
  );
});

void test("the end of a pass does not say a language is done while a key was left empty", async () => {
  server.texts = { "a.one": { en: "One" }, "a.two": { en: "Two" } };
  const { session, editing, save, ui } = await openQueue(
    queueUrl("fr"),
    (shown) => (shown.isFinished.value ? vue.h(QueueDone) : null),
  );
  editing.draft.value = "Un";
  await save.save();
  await vue.nextTick();
  session.previous();
  editing.draft.value = "";
  await save.save();
  await vue.nextTick();
  editing.draft.value = "Deux";
  await save.save();
  await settle();
  assert.equal(session.missingTotal.value, 1);
  assert.equal(
    ui.propsOf("DmsEmptyState")[0].title,
    "dms_lang.queue.reviewed_title",
  );
});
