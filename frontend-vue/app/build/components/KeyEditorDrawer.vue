<script setup lang="ts">
import { ownValue } from '../../utils/ownValue.ts'
import { useKeyActions } from '../../composables/translation/useKeyActions'
import { useLocaleNames } from '../../composables/translation/useLocaleNames'
import { useMutationToast } from '../../composables/translation/useMutationToast'
import { useWorkspaceFlat } from '../../composables/translation/useWorkspaceFlat'
import type { FlatTranslationRow, KeyPanelHeader } from '../../types/lang'
import {
  storedText,
  type ExpectedText,
  type HandedText,
  type SaveState,
} from '../../utils/keySaves'
import type { CellHold } from '../composables/useCellSaves'
import {
  clearsBaseText,
  useBaseClearQuestion,
  useEditStarts,
  useKeySaves,
  useSaveStates,
} from '../composables/useKeySaves'
import {
  checkMessage,
  formatTokens,
  hasBlockingIssue,
  isLocaleValueMissing,
  messageIssueText,
  NAMESPACE_SEPARATOR,
  placeholdersOf,
  stringValue,
  type MessageIssue,
} from '../../utils/translations'
import ShortcutKbds from './ShortcutKbds.vue'
import { useFieldFocus } from '../drawer/fieldFocus'
import type { FieldStatus } from '../drawer/fieldStatus'
import KeyLanguageField from '../drawer/KeyLanguageField.vue'
import { KEY_PANEL_KEYS } from '../../utils/shortcuts'

interface Props {
  keys: string[]
  /** The workspace the panel reads and saves, frozen while a key shows. */
  workspace: string
  startIndex: number
  editable: boolean
  manageKeys: boolean
  /** A key the workspace does not hold yet (a module key being overridden). */
  seed?: FlatTranslationRow
  /** Language whose field gets the focus when a key opens. */
  focusLocale?: string
  /** Text typed elsewhere (a matrix cell) for the key that opens. */
  initialDrafts?: Record<string, HandedText>
  /**
   * Set to `false` to close the panel from outside (the URL lost its key):
   * it saves what it can, hands the rest to the matrix cells, and closes.
   */
  open?: boolean
  /** A read-only module key can be overridden in the project files. */
  canOverride?: boolean
  /** The DMS drawer this panel is the body of: closing it saves first. */
  containerId?: string
}

interface Emits {
  /** Closes the DMS drawer without running its close guard again. */
  success: []
  /** What the DMS row header shows of the key (`useKeyPanel`). */
  header: [header: KeyPanelHeader]
  navigate: [key: string]
  override: [key: string]
  /** Texts that could not be saved as the panel closed, handed to their cells. */
  keep: [holds: CellHold[]]
}

interface KnownInherited {
  key: string
  inherited: FlatTranslationRow['inherited']
}

const props = withDefaults(defineProps<Props>(), {
  seed: undefined,
  focusLocale: undefined,
  initialDrafts: undefined,
  open: true,
  canOverride: false,
  containerId: undefined,
})
const emit = defineEmits<Emits>()

const { t } = useI18n()
const toast = useToast()
const { flatOf } = useWorkspaceFlat()
const { nativeName } = useLocaleNames()
const { renameKey, deleteKey, revertToModule } = useKeyActions()
const { reportFailure } = useMutationToast()
const saves = useKeySaves()

const isOpen = ref(props.open)
const workspace = ref(props.workspace)
const flat = computed(() => flatOf(workspace.value))
const currentKey = ref(props.keys[props.startIndex] ?? '')
const drafts = ref<Record<string, string>>({})
const editStarts = useEditStarts()
const knownInherited = ref<KnownInherited | null>(null)
const fieldStates = ref<Record<string, SaveState>>({})
const fieldErrors = ref<Record<string, string>>({})
const blocked = ref<Record<string, boolean>>({})
const {
  question: baseClear,
  ask: askBaseClear,
  left: baseClearLeft,
} = useBaseClearQuestion()
const states = useSaveStates(fieldStates)
const body = useTemplateRef<HTMLElement>('body')
const { fieldInput, focusField } = useFieldFocus(body)
const fieldIds = useId()
let queue: Promise<unknown> = Promise.resolve()

const key = computed(() => currentKey.value)
const position = computed(() => props.keys.indexOf(key.value))
const storedRow = computed(() =>
  flat.value.rows.find((entry) => entry.key === key.value),
)
const isStored = computed(() => storedRow.value !== undefined)
const row = computed<FlatTranslationRow>(
  () =>
    storedRow.value ??
    (props.seed?.key === key.value ? props.seed : undefined) ?? {
      key: key.value,
      values: {},
      inherited: knownInheritedOf(key.value),
    },
)
const base = computed(() => flat.value.defaultLocale)
const baseText = computed(() => draftOf(base.value))
const locales = computed(() => [
  base.value,
  ...flat.value.locales.filter((code) => code !== base.value),
])
const crumbs = computed(() =>
  key.value.split(NAMESPACE_SEPARATOR).slice(0, -1).join(' › '),
)
const changedCodes = computed(() => locales.value.filter(isChanged))
const missingCount = computed(
  () => locales.value.filter((code) => statusOf(code) === 'missing').length,
)
const issueCount = computed(
  () => locales.value.filter((code) => issuesOf(code).length > 0).length,
)
/** The base text's placeholders, `{price} {count}`; empty without any. */
const placeholders = computed(() =>
  formatTokens(placeholdersOf(baseText.value)),
)
const hasInherited = computed(() =>
  Object.values(row.value.inherited ?? {}).some(
    (value) => !isLocaleValueMissing(value),
  ),
)
const pendingCount = computed(() => locales.value.filter(isWaiting).length)
const isBusy = computed(() =>
  Object.values(fieldStates.value).includes('saving'),
)
const hasPrevious = computed(() => position.value > 0)
const hasNext = computed(
  () => position.value >= 0 && position.value < props.keys.length - 1,
)

useUnsavedChanges({ dirty: () => changedCodes.value.length > 0 })

function ownOf(code: string): string {
  return isStored.value ? stringValue(ownValue(row.value.values, code)) : ''
}

function inheritedOf(code: string): string {
  const inherited = ownValue(row.value.inherited, code)
  if (!isLocaleValueMissing(inherited)) return stringValue(inherited)
  return isStored.value ? '' : stringValue(ownValue(row.value.values, code))
}

function baselineOf(code: string): string {
  return ownOf(code) || inheritedOf(code)
}

function draftOf(code: string): string {
  return ownValue(drafts.value, code) ?? baselineOf(code)
}

function isChanged(code: string): boolean {
  const draft = ownValue(drafts.value, code)
  if (draft === undefined || draft === baselineOf(code)) return false
  return Boolean(draft.trim()) || Boolean(ownOf(code))
}

function storedOf(code: string): string | null {
  return ownOf(code) || null
}

function expectedOf(code: string): ExpectedText {
  return editStarts.has(code) ? editStarts.of(code) : storedOf(code)
}

function hasConflict(code: string): boolean {
  return (
    isChanged(code) &&
    editStarts.has(code) &&
    editStarts.of(code) !== storedOf(code)
  )
}

function isWaiting(code: string): boolean {
  return (
    hasConflict(code) ||
    ownValue(fieldStates.value, code) === 'error' ||
    ownValue(blocked.value, code) === true
  )
}

function saveStateOf(code: string): SaveState {
  return ownValue(blocked.value, code) ? 'error' : states.stateOf(code)
}

function startEdit(code: string) {
  editStarts.begin(code, storedOf(code))
}

function statusOf(code: string): FieldStatus {
  if (!draftOf(code).trim()) return 'missing'
  if (isChanged(code)) return 'done'
  if (!ownOf(code) && inheritedOf(code)) return 'inherited'
  if (ownOf(code) && row.value.inherited?.[code]) return 'overridden'
  if (row.value.outdated?.includes(code)) return 'outdated'
  return 'done'
}

function issuesOf(code: string): MessageIssue[] {
  return checkMessage(code === base.value ? '' : baseText.value, draftOf(code))
}

function issueOfKind(code: string, kind: MessageIssue['kind']) {
  return issuesOf(code).find((issue) => issue.kind === kind)
}

function setFieldState(code: string, state: SaveState, error = '') {
  states.setState(code, state)
  fieldErrors.value = { ...fieldErrors.value, [code]: error }
  blocked.value = { ...blocked.value, [code]: false }
}

function block(code: string) {
  setFieldState(code, 'idle')
  blocked.value = { ...blocked.value, [code]: true }
}

function setDraft(code: string, value: string) {
  startEdit(code)
  drafts.value = { ...drafts.value, [code]: value }
  if (ownValue(blocked.value, code)) setFieldState(code, 'idle')
}

function discardDraft(code: string) {
  const { [code]: _dropped, ...rest } = drafts.value
  drafts.value = rest
  editStarts.end(code)
  setFieldState(code, 'idle')
}

function overwrite(code: string) {
  editStarts.set(code, storedOf(code))
  save([code])
}

function fieldIdOf(code: string): string {
  return `${fieldIds}-${code}`
}

function insertAtCaret(code: string, token: string) {
  const input = fieldInput(code)
  const current = draftOf(code)
  const start = input?.selectionStart ?? current.length
  const end = input?.selectionEnd ?? current.length
  setDraft(code, `${current.slice(0, start)}${token}${current.slice(end)}`)
  focusField(code, start + token.length)
}

function rewrite(code: string, value: string) {
  setDraft(code, value)
  focusField(code)
}

function knownInheritedOf(path: string) {
  return knownInherited.value?.key === path
    ? knownInherited.value.inherited
    : undefined
}

function settle(codes: string[], values: Record<string, string>) {
  const rest = new Map(Object.entries(drafts.value))
  const texts = new Map(Object.entries(values))
  for (const code of codes) {
    const text = texts.get(code)
    const isDone = rest.get(code) === text
    if (isDone) rest.delete(code)
    if (isDone) editStarts.end(code)
    else editStarts.set(code, storedText(text ?? ''))
    setFieldState(code, 'idle')
    states.flashSaved(code)
  }
  drafts.value = Object.fromEntries(rest)
}

function collect(codes: string[]) {
  const values: Record<string, string> = {}
  const expected: Record<string, ExpectedText> = {}
  for (const code of codes.filter(isChanged)) {
    if (hasConflict(code)) continue
    if (hasBlockingIssue(issuesOf(code))) {
      block(code)
      continue
    }
    values[code] = draftOf(code)
    expected[code] = expectedOf(code)
  }
  return { values, expected }
}

function isClearingBase(codes: string[]): boolean {
  const code = base.value
  const stored = inheritedOf(code) ? '' : ownOf(code)
  return (
    codes.includes(code) &&
    isChanged(code) &&
    clearsBaseText(code, base.value, draftOf(code), stored)
  )
}

async function confirmBaseClear(codes: string[]) {
  if (!isClearingBase(codes)) return
  if (!(await askBaseClear(key.value))) discardDraft(base.value)
}

async function persist(codes: string[]): Promise<boolean> {
  const path = key.value
  const target = workspace.value
  await confirmBaseClear(codes)
  if (key.value !== path) return false
  const { values, expected } = collect(codes)
  const sent = Object.keys(values)
  const isHeld = codes.some((code) => blocked.value[code] || hasConflict(code))
  if (!sent.length) return !isHeld
  sent.forEach((code) => setFieldState(code, 'saving'))
  const outcome = await saves.write({
    workspace: target,
    key: path,
    values,
    expected,
  })
  if (outcome.status === 'failed') {
    sent.forEach((code) => setFieldState(code, 'error', outcome.message))
    return false
  }
  if (key.value === path) settle(sent, values)
  return !isHeld
}

function save(codes: string[]): Promise<boolean> {
  const run = queue.then(() => persist(codes))
  queue = run.catch(() => undefined)
  return run
}

/** Saves the text of the field left; one with nothing to save shows the stored text again. */
function onFieldBlur(code: string) {
  if (!document.hasFocus()) return
  if (isChanged(code)) save([code])
  else if (
    Object.hasOwn(drafts.value, code) &&
    states.stateOf(code) !== 'saving'
  )
    discardDraft(code)
}

async function flush(): Promise<boolean> {
  await queue
  return save(changedCodes.value)
}

function takeDrafts(typed: Record<string, HandedText> = {}) {
  for (const [code, handed] of Object.entries(typed)) {
    const { text, start = expectedOf(code) } = handed
    editStarts.set(code, start)
    drafts.value = { ...drafts.value, [code]: text }
  }
  focusField(props.focusLocale)
}

function show(path: string, typed?: Record<string, HandedText>) {
  workspace.value = props.workspace
  currentKey.value = path
  fieldStates.value = {}
  fieldErrors.value = {}
  blocked.value = {}
  drafts.value = {}
  editStarts.clear()
  takeDrafts(typed)
}

async function go(step: number) {
  const next =
    props.keys[(position.value < 0 ? props.startIndex : position.value) + step]
  if (next === undefined) return
  if (!(await flush())) return
  show(next)
  emit('navigate', next)
}

async function saveAndNext() {
  if (!(await flush())) return
  if (position.value < props.keys.length - 1) go(1)
}

function finish() {
  isOpen.value = false
  emit('success')
}

function blockingText(code: string): string {
  return issuesOf(code)
    .filter((issue) => issue.severity === 'error')
    .map((issue) => messageIssueText(issue, t))
    .join(' ')
}

function holdOf(code: string): CellHold {
  const isConflict = hasConflict(code)
  const start = expectedOf(code)
  return {
    workspace: workspace.value,
    key: key.value,
    code,
    draft: draftOf(code),
    message: isConflict
      ? t('dms_lang.drawer.conflict')
      : ownValue(fieldErrors.value, code) || blockingText(code),
    isConflict,
    expected: isConflict ? storedOf(code) : start,
    start,
  }
}

async function closeFromOutside() {
  const isSaved = await flush()
  if (!isSaved) emit('keep', changedCodes.value.map(holdOf))
  finish()
}

async function rename() {
  if (!(await flush())) return
  const renamed = await renameKey(key.value)
  if (renamed) finish()
}

async function markReviewed(code: string) {
  const path = key.value
  const outcome = await saves.markReviewed(
    { workspace: workspace.value, key: path },
    code,
  )
  if (outcome.status === 'failed') return reportFailure(outcome.error)
  toast.add({
    title: t('dms_lang.drawer.reviewed', { code, key: path }),
    color: 'success',
    icon: 'i-ph-check',
  })
}

async function remove() {
  if (!(await flush())) return
  const isDone = hasInherited.value
    ? await revertToModule(key.value)
    : await deleteKey(key.value)
  if (isDone) finish()
}

function stayOnKey() {
  toast.add({
    title: t('dms_lang.drawer.stays_title', { key: key.value }),
    description: t('dms_lang.drawer.stays_description'),
    color: 'warning',
    icon: 'i-ph-warning',
  })
  const waiting = locales.value.find(isWaiting)
  if (waiting) fieldInput(waiting)?.scrollIntoView({ block: 'nearest' })
}

watch(
  () =>
    [
      props.keys[props.startIndex],
      props.initialDrafts,
      props.workspace,
    ] as const,
  async ([target, typed, next], _previous, onCleanup) => {
    if (target === undefined) return
    if (target === key.value && next === workspace.value)
      return takeDrafts(typed)
    let isSuperseded = false
    onCleanup(() => (isSuperseded = true))
    const isSaved = await flush()
    if (isSuperseded) return
    if (isSaved) show(target, typed)
    else stayOnKey()
    emit('navigate', key.value)
  },
)

watch(
  () => props.focusLocale,
  (code) => focusField(code),
)

watch(
  storedRow,
  (stored) => {
    if (stored?.inherited && Object.keys(stored.inherited).length)
      knownInherited.value = { key: stored.key, inherited: stored.inherited }
  },
  { immediate: true },
)

watch(
  () => props.open,
  (open) => {
    if (!open && isOpen.value) closeFromOutside()
  },
)

if (props.containerId)
  onScopeDispose(useLeaveGuard().addGuard(props.containerId, flush))

watchEffect(() =>
  emit('header', {
    key: key.value,
    crumbs: crumbs.value,
    missingCount: missingCount.value,
    issueCount: issueCount.value,
    placeholders: placeholders.value,
    index: position.value,
    total: props.keys.length,
    hasPrevious: hasPrevious.value,
    hasNext: hasNext.value,
    previous: () => go(-1),
    next: () => go(1),
  }),
)

onMounted(() => show(key.value, props.initialDrafts))
</script>

<template>
  <!-- Fills the drawer's flex body, so the DMS footer sits at its end. -->
  <div class="flex flex-1 flex-col gap-4">
    <div
      ref="body"
      class="space-y-4"
    >
      <div
        v-for="code in locales"
        :key="`${key}-${code}`"
        :data-locale="code"
        class="space-y-1.5"
      >
        <KeyLanguageField
          :code="code"
          :base="base"
          :base-text="baseText"
          :row="row"
          :field-errors="fieldErrors"
          :editable="props.editable"
          :t="t"
          :native-name="nativeName"
          :field-id-of="fieldIdOf"
          :has-conflict="hasConflict"
          :save-state-of="saveStateOf"
          :status-of="statusOf"
          :issues-of="issuesOf"
          :issue-of-kind="issueOfKind"
          :draft-of="draftOf"
          :own-of="ownOf"
          :save="save"
          :set-draft="setDraft"
          :discard-draft="discardDraft"
          :overwrite="overwrite"
          :mark-reviewed="markReviewed"
          :insert-at-caret="insertAtCaret"
          :rewrite="rewrite"
          :on-field-blur="onFieldBlur"
          :save-and-next="saveAndNext"
        />
      </div>
    </div>
    <!-- The DMS footer: at the drawer's bottom edge under a short key,
      sticking there while the languages run past it. A size container: the
      shortcut hint follows the drawer's width, not the window's. -->
    <DmsContainerFooter data-key-panel-footer>
      <div class="@container w-full space-y-2">
        <div
          v-if="props.editable"
          class="text-dimmed flex items-center justify-between gap-2 text-xs"
        >
          <span aria-live="polite">
            <template v-if="isBusy">
              {{ $t('dms_lang.drawer.saving') }}
            </template>
            <span
              v-else-if="pendingCount"
              class="text-error"
            >
              {{ $t('dms_lang.drawer.unsaved_count', pendingCount) }}
            </span>
            <template v-else>{{ $t('dms_lang.drawer.autosave') }}</template>
          </span>
          <span class="hidden items-center gap-1 @sm:inline-flex">
            <ShortcutKbds :keys="KEY_PANEL_KEYS.saveNext" />
            {{ $t('dms_lang.drawer.save_next') }}
          </span>
        </div>
        <div class="flex w-full items-center gap-2">
          <template v-if="props.manageKeys && isStored">
            <UButton
              v-if="!hasInherited"
              icon="i-ph-pencil-simple"
              color="neutral"
              variant="ghost"
              size="sm"
              :label="$t('dms_lang.drawer.rename')"
              @click="rename"
            />
            <UButton
              :icon="
                hasInherited ? 'i-ph-arrow-counter-clockwise' : 'i-ph-trash'
              "
              :color="hasInherited ? 'neutral' : 'error'"
              variant="ghost"
              size="sm"
              :label="
                hasInherited
                  ? $t('dms_lang.drawer.revert_module')
                  : $t('dms_lang.drawer.delete')
              "
              @click="remove"
            />
          </template>
          <UButton
            v-if="!props.editable && props.canOverride"
            icon="i-ph-git-fork"
            color="neutral"
            variant="outline"
            size="sm"
            :label="$t('dms_lang.override.action')"
            @click="emit('override', key)"
          />
          <div class="flex-1" />
          <UButton
            v-if="props.editable"
            icon="i-ph-check"
            size="sm"
            :loading="isBusy"
            :disabled="!changedCodes.length"
            :label="$t('dms_lang.drawer.save')"
            @click="flush()"
          />
        </div>
      </div>
    </DmsContainerFooter>
    <DmsConfirmModal
      v-for="question in baseClear ? [baseClear] : []"
      :key="question.id"
      v-bind="saves.clearBaseDialog(question.key)"
      @close="question.answer"
      @after:leave="baseClearLeft(question.id)"
    />
  </div>
</template>
