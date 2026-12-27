import { ownValue } from '../../utils/ownValue.ts'
import type { ComputedRef, Ref } from 'vue'
import type { FlatTranslationRow } from '../../types/lang'
import type { QueueSession } from '../../composables/translation/useQueueSession'
import type { KeySaveFailureKind } from '../../utils/keySaveErrors'
import {
  savedText as expectedTextOf,
  storedText,
  type ExpectedText,
} from '../../utils/keySaves'
import { DRAFT_SEPARATOR, type DraftId } from '../../utils/queueDrafts'
import type { QueueEditing } from './useQueueEditing'
import { useKeySaves, type KeyWriteFailed } from './useKeySaves'
import { useQueueToasts } from './useQueueToasts'
import { useI18nWorkspaces } from '../../composables/translation/useI18nWorkspaces.ts'
import { normalizeDraft } from '../../composables/translation/useLanguageQueue.ts'
import { useMutationToast } from '../../composables/translation/useMutationToast.ts'
import { useWorkspaceContext } from '../../composables/translation/useWorkspaceContext.ts'

/** A text the server refused, with its problems. */
interface Rejection {
  key: string
  value: string
  problems: string[]
}

/**
 * A save on its way: where its text was typed, which stays the same when the
 * page shows another language meanwhile, the text it expects to replace, the
 * text typed and the text it stores.
 */
interface QueueWrite {
  target: DraftId
  expected: ExpectedText
  typed: string
  value: string
  shouldAdvance: boolean
}

interface QueueSaveState {
  isSaving: Ref<boolean>
  isReviewing: Ref<boolean>
  armed: Ref<string>
  rejection: Ref<Rejection | null>
}

interface QueueSaveContext {
  session: QueueSession
  editing: QueueEditing
  state: QueueSaveState
  saves: ReturnType<typeof useKeySaves>
  toasts: ReturnType<typeof useQueueToasts>
  failures: ReturnType<typeof useMutationToast>
  workspace: Ref<string>
  canEdit: Ref<boolean>
  languageName: ComputedRef<string>
  t: ReturnType<typeof useI18n>['t']
  confirm: ReturnType<typeof useConfirm>['confirm']
}

type SaveFailureHandler = (
  context: QueueSaveContext,
  write: QueueWrite,
  outcome: KeyWriteFailed,
) => void

function armId(key: string, value: string): string {
  return [key, value].join(DRAFT_SEPARATOR)
}

function isArmedFor(context: QueueSaveContext, key: string): boolean {
  return context.state.armed.value === armId(key, context.editing.draft.value)
}

/** Where a text typed for a key goes: the workspace and the language shown. */
function targetOf(context: QueueSaveContext, key: string): DraftId {
  const { workspace, session } = context
  return { workspace: workspace.value, locale: session.locale.value, key }
}

/** Whether the queue still shows the workspace and the language of a text. */
function isShown(context: QueueSaveContext, target: DraftId): boolean {
  const shown = targetOf(context, target.key)
  return shown.workspace === target.workspace && shown.locale === target.locale
}

/** Drops a key deleted elsewhere, its draft offered in a toast. */
function onDeleted(context: QueueSaveContext, target: DraftId) {
  const { session, saves, toasts } = context
  const draft = session.drafts.at(target)
  draft.drop()
  saves.dropRow(target)
  toasts.announceDeleted(target.key, draft.text)
}

function onInvalid(
  context: QueueSaveContext,
  write: QueueWrite,
  outcome: KeyWriteFailed,
) {
  const { details } = outcome.failure
  context.state.rejection.value = {
    key: write.target.key,
    value: context.session.drafts.at(write.target).text ?? write.typed,
    problems: details.length ? details : [outcome.message],
  }
}

const SAVE_FAILURES: Record<KeySaveFailureKind, SaveFailureHandler> = {
  conflict: (context, write, outcome) =>
    context.failures.reportFailure(outcome.error, {
      fallbackKey: 'dms_lang.queue.conflict_description',
      params: { key: write.target.key },
    }),
  deleted: (context, write) => onDeleted(context, write.target),
  invalid: onInvalid,
  other: (context, write, outcome) =>
    context.failures.reportFailure(outcome.error, {
      fallbackKey: 'dms_lang.matrix.save_failed',
      params: { key: write.target.key, code: write.target.locale },
      retry: () => void send(context, write),
    }),
}

/**
 * Sends a text, expecting the one its draft started on. Once saved, a text
 * typed during the save stays as a draft, and the queue stays on its key; a
 * queue that shows another language by then does not move.
 */
async function send(context: QueueSaveContext, write: QueueWrite) {
  const { session, state, saves } = context
  const { target, expected, typed, value } = write
  const { workspace, locale, key } = target
  state.isSaving.value = true
  const outcome = await saves.write({
    workspace,
    key,
    values: { [locale]: value },
    expected: { [locale]: expected },
  })
  state.isSaving.value = false
  if (outcome.status === 'failed')
    return SAVE_FAILURES[outcome.failure.kind](context, write, outcome)
  const draft = session.drafts.at(target)
  const isTypedMeanwhile = draft.text !== undefined && draft.text !== typed
  draft.settle({ typed, stored: storedText(value) })
  if (!isShown(context, target)) return
  const step = session.complete(key, write.shouldAdvance && !isTypedMeanwhile)
  context.toasts.showStep(step)
}

function confirmClear(context: QueueSaveContext, row: FlatTranslationRow) {
  const { t } = context
  const name = context.languageName.value
  return context.confirm({
    title: t('dms_lang.queue.clear_title', { name, key: row.key }),
    description: t('dms_lang.queue.clear_description', { name }),
    color: 'warning',
    icon: 'i-ph-eraser',
    confirmLabel: t('dms_lang.queue.clear_submit'),
    initialFocus: 'cancel',
  })
}

/** Why the draft cannot be saved yet, said in a toast; none when it can. */
function holdBack(context: QueueSaveContext, key: string): boolean {
  const { editing, toasts, state } = context
  if (editing.conflict.value !== undefined) {
    toasts.warnConflict(key)
    return true
  }
  if (editing.isBlocked.value) {
    toasts.warnBlocked()
    return true
  }
  if (!editing.issues.value.length || isArmedFor(context, key)) return false
  state.armed.value = armId(key, editing.draft.value)
  return true
}

/** A draft back to the saved text: nothing to send, the key is done (or skipped when empty). */
function settleUnchanged(
  context: QueueSaveContext,
  row: FlatTranslationRow,
  value: string,
  shouldAdvance: boolean,
) {
  const { session, toasts } = context
  session.drafts.drop(row.key)
  if (value) return toasts.showStep(session.complete(row.key, shouldAdvance))
  if (shouldAdvance) toasts.showStep(session.skip())
}

/**
 * Saves the draft of the key shown, then moves on unless `shouldAdvance` is
 * false. A draft with issues asks for a second press; an empty one asks
 * before clearing the text.
 */
async function save(context: QueueSaveContext, shouldAdvance: boolean) {
  const { session, editing, state } = context
  const row = session.current.value
  if (!row || state.isSaving.value || !context.canEdit.value) return
  const typed = editing.draft.value
  const value = normalizeDraft(typed)
  if (value === editing.savedText.value)
    return settleUnchanged(context, row, value, shouldAdvance)
  if (holdBack(context, row.key)) return
  const target = targetOf(context, row.key)
  const start = session.drafts.startOf(row.key)
  const expected =
    start === undefined
      ? expectedTextOf(ownValue(row.values, target.locale))
      : start
  if (!value && !(await confirmClear(context, row))) return
  await send(context, { target, expected, typed, value, shouldAdvance })
}

/** Acknowledges "To review" without changing the text, then moves on. */
async function markReviewed(context: QueueSaveContext) {
  const { session, state, saves, t } = context
  const row = session.current.value
  if (!row || state.isReviewing.value) return
  state.isReviewing.value = true
  const target = targetOf(context, row.key)
  const { locale: code, key } = target
  const outcome = await saves.markReviewed(target, code)
  state.isReviewing.value = false
  if (outcome.status === 'failed') {
    if (outcome.failure.kind === 'deleted') return onDeleted(context, target)
    return context.failures.reportFailure(outcome.error)
  }
  context.toasts.notify(t('dms_lang.drawer.reviewed', { code, key }))
  if (isShown(context, target)) context.toasts.showStep(session.complete(key))
}

function saveState(): QueueSaveState {
  return {
    isSaving: ref(false),
    isReviewing: ref(false),
    armed: ref(''),
    rejection: ref<Rejection | null>(null),
  }
}

function rejectedProblems(context: QueueSaveContext): string[] {
  const rejected = context.state.rejection.value
  const row = context.session.current.value
  if (!rejected || rejected.key !== row?.key) return []
  return rejected.value === context.editing.draft.value ? rejected.problems : []
}

/** What the queue's save offers its editor: the state and the actions. */
function saveActions(context: QueueSaveContext) {
  const { session, state } = context
  const current = () => session.current.value
  return {
    ...state,
    isArmed: computed(() => {
      const row = current()
      return !!row && isArmedFor(context, row.key)
    }),
    rejectedProblems: computed(() => rejectedProblems(context)),
    save: () => save(context, true),
    /** Saves the draft and stays on its key (nothing to do without a draft). */
    saveInPlace: () => {
      const row = current()
      if (row && session.drafts.has(row.key)) void save(context, false)
    },
    /** Keeps the value saved elsewhere: the draft goes. */
    useTheirs: () => {
      const row = current()
      if (row) session.drafts.drop(row.key)
    },
    /** Saves the draft over the value saved elsewhere meanwhile. */
    overwrite: () => {
      const row = current()
      if (!row) return
      session.drafts.rebase(row.key, ownValue(row.values, session.locale.value))
      void save(context, true)
    },
    markReviewed: () => markReviewed(context),
  }
}

/**
 * The save protocol of the translation queue, on the module's one save
 * engine (`useKeySaves`): a draft expects the text it started on, a refused
 * write says why (conflict, deleted key, invalid message) and a text typed
 * during a save is kept.
 */
export function useQueueSave(
  session: QueueSession,
  editing: QueueEditing,
  languageName: ComputedRef<string>,
) {
  const { selectedWorkspace } = useI18nWorkspaces()
  const { canEditValues } = useWorkspaceContext()
  const context: QueueSaveContext = {
    session,
    editing,
    languageName,
    state: saveState(),
    saves: useKeySaves(),
    toasts: useQueueToasts(),
    failures: useMutationToast(),
    workspace: selectedWorkspace,
    canEdit: canEditValues,
    t: useI18n().t,
    confirm: useConfirm().confirm,
  }
  watch([selectedWorkspace, session.locale], () => {
    context.state.armed.value = ''
  })
  return saveActions(context)
}

export type QueueSave = ReturnType<typeof useQueueSave>
