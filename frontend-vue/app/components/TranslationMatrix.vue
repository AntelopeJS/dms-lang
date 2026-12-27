<script setup lang="ts">
import { ownValue } from '../utils/ownValue.ts'
import {
  DEFAULT_WORKSPACE,
  useI18nWorkspaces,
} from '../composables/translation/useI18nWorkspaces'
import { useKeyActions } from '../composables/translation/useKeyActions'
import { useLangFormat } from '../composables/translation/useLangFormat'
import {
  PAGE_ACTIONS,
  linkWithQuery,
  useLangLinks,
} from '../composables/translation/useLangLinks'
import { useLanguageActions } from '../composables/translation/useLanguageActions'
import { useLocaleNames } from '../composables/translation/useLocaleNames'
import { useWorkspaceContext } from '../composables/translation/useWorkspaceContext'
import { useWorkspaceRoute } from '../composables/translation/useWorkspaceRoute'
import type { ComponentPublicInstance } from 'vue'
import {
  useActiveElement,
  useElementSize,
  useIntersectionObserver,
} from '@vueuse/core'
import { useDmsRouter } from '#dms/frontend-module'
import type { FlatTranslationRow, LanguageCoverage } from '../types/lang'
import {
  useWorkspaceFlat,
  useWorkspaceFlatSync,
} from '../composables/translation/useWorkspaceFlat'
import { stringValue } from '../utils/translations'
import PlaceholderText from '../build/components/PlaceholderText.vue'
import MatrixCell from '../build/components/matrix/MatrixCell.vue'
import MatrixColumns from '../build/components/matrix/MatrixColumns.vue'
import MatrixGroupHeader from '../build/components/matrix/MatrixGroupHeader.vue'
import MatrixKeyCell from '../build/components/matrix/MatrixKeyCell.vue'
import MatrixToolbar from '../build/components/matrix/MatrixToolbar.vue'
import {
  useCellSaves,
  type CellAddress,
} from '../build/composables/useCellSaves'
import { useCellEditor, type CellRef } from '../build/composables/useCellEditor'
import {
  focusNeighbourCell,
  useCellMoves,
  type JumpStep,
} from '../build/composables/useCellMoves'
import { useKeyPanel } from '../build/composables/useKeyPanel'
import { useMatrixRows } from '../build/composables/useMatrixRows'
import { useMatrixView } from '../build/composables/useMatrixView'
import { useMatrixFilters } from '../build/composables/useMatrixFilters'
import { useMatrixExport } from '../build/composables/useMatrixExport'
import { useMatrixColumns } from '../build/composables/useMatrixColumns'
import MatrixDoneBanner from '../build/matrix/MatrixDoneBanner.vue'
import MatrixFooter from '../build/matrix/MatrixFooter.vue'
import MatrixLanguageHeader from '../build/matrix/MatrixLanguageHeader.vue'
import MatrixNoRows from '../build/matrix/MatrixNoRows.vue'
import { MATRIX_KEYS, shortcutName } from '../utils/shortcuts'

const COMPACT_WIDTH = 768
const OPEN_OVERLAY = '[role="dialog"][data-state="open"], [role="alertdialog"]'
const SCROLL_MARGIN = '400px'
const SKELETON_ROWS = 6

const { t } = useI18n()
const { formatCount } = useLangFormat()
const { selectedWorkspace, editable: serverEditable } = useI18nWorkspaces()
const { flat, isLoaded, isLoading, hasError, reload } = useWorkspaceFlat()
useWorkspaceFlatSync()
const {
  current,
  isUnknown,
  isResolved,
  isDefault,
  isModules,
  canEditValues,
  canManage,
  canManageKeys,
} = useWorkspaceContext()
const { nameAmong, fullName } = useLocaleNames()
const { addKey } = useKeyActions()
const { addLanguage } = useLanguageActions()
const { route, pageAction, clearPageAction, selectWorkspace } =
  useWorkspaceRoute()
const router = useDmsRouter()
const toast = useToast()
const links = useLangLinks()
const { filters, order, saveOrder, sanitize, resetFilters } = useMatrixView()

const pinned = ref<Set<string>>(new Set())
const root = useTemplateRef<ComponentPublicInstance>('root')
const scroller = useTemplateRef<HTMLElement>('scroller')
const sentinel = useTemplateRef<HTMLElement>('sentinel')
const rootElement = computed<HTMLElement | undefined>(() => root.value?.$el)
const { width } = useElementSize(rootElement, {
  width: Number.POSITIVE_INFINITY,
  height: 0,
})
const isCompact = computed(() => width.value < COMPACT_WIDTH)

const rowsByKey = computed(
  () => new Map(flat.value.rows.map((row) => [row.key, row])),
)
const saves = useCellSaves(rowOf, (address) => {
  if (address.workspace === selectedWorkspace.value) pin(address.key)
})

const {
  languages,
  languageByCode,
  targetLanguages,
  todoLanguage,
  columnCodes,
  columns,
  columnSiblings,
  compactColumn,
  tableMinWidth,
} = useMatrixColumns({ flat, filters, order, isCompact, nameAmong, fullName })

const { rows, groups, counts, targets, namespaces, isRowDone } =
  useMatrixFilters(flat, filters, pinned)
const doneCount = computed(() => rows.value.filter(isRowFinished).length)
const rowCount = computed(() => rows.value.length)
const view = useMatrixRows(groups, rowCount)
const rowIndex = computed(
  () => new Map(view.renderedRows.value.map((row, index) => [row.key, index])),
)

const panel = useKeyPanel({
  keys: () => rows.value.map((row) => row.key),
  editable: () => canEditValues.value,
  manageKeys: () => canManageKeys.value,
  canOverride: () => isModules.value && serverEditable.value,
  isKnown: (key) => rowsByKey.value.has(key),
  onUnknown: (key) => void dropUnknownKey(key),
  onKeep: (holds) => saves.hold(holds),
  onOverride: (key) => {
    const row = rowsByKey.value.get(key)
    if (row) void overrideKey(row)
  },
})
const moves = useCellMoves({
  view,
  groups,
  columnCodes,
  targets,
  baseLocale: () => flat.value.defaultLocale,
  isPending: (key, code) => saves.isPending(at(key, code)),
})
const editor = useCellEditor({
  saves,
  panel,
  workspace: selectedWorkspace,
  baseLocale: () => flat.value.defaultLocale,
  locales: () => flat.value.locales,
  canEdit: () => canEditValues.value,
  shownValue,
  targetOf: moves.targetOf,
  onStart: pin,
  onMoveEnd: focusCell,
})

const countedLabel = computed(() =>
  targets.value.length === 1
    ? (languageByCode.value.get(targets.value[0])?.name ?? targets.value[0])
    : t(
        'dms_lang.matrix.languages_counted',
        { count: targets.value.length },
        targets.value.length,
      ),
)

useUnsavedChanges({
  dirty: () => saves.hasUnsaved.value || editor.hasOpenDraft.value,
})

function at(key: string, code: string): CellAddress {
  return { workspace: selectedWorkspace.value, key, code }
}

function rowOf(address: CellAddress): FlatTranslationRow | undefined {
  if (address.workspace !== selectedWorkspace.value) return undefined
  return rowsByKey.value.get(address.key)
}

function isRowFinished(row: FlatTranslationRow): boolean {
  return (
    isRowDone(row) && !saves.hasRowFailure(selectedWorkspace.value, row.key)
  )
}

function pin(key: string) {
  if (pinned.value.has(key)) return
  pinned.value = new Set([...pinned.value, key])
}

function rowValue(row: FlatTranslationRow | undefined, code: string): string {
  return row
    ? saves.shownValue(
        at(row.key, code),
        stringValue(ownValue(row.values, code)),
      )
    : ''
}

function shownValue(key: string, code: string): string {
  return rowValue(rowsByKey.value.get(key), code)
}

async function dropUnknownKey(key: string) {
  toast.add({
    title: t('dms_lang.matrix.key_not_found', { key }),
    description: t('dms_lang.matrix.key_not_found_description'),
    color: 'warning',
    icon: 'i-ph-magnifying-glass',
  })
  if (route.query.key !== key) return
  await router.replace(
    linkWithQuery(route.path, { ...route.query, key: undefined }),
  )
}

function jumpToMissing(step: JumpStep) {
  const target = moves.nextMissing(editor.cursor.value, step)
  if (!target) return
  view.reveal(target.key)
  editor.startEdit(target.key, target.code)
  nextTick(() =>
    rootElement.value
      ?.querySelector('[data-editing]')
      ?.scrollIntoView({ block: 'center', inline: 'nearest' }),
  )
}

const activeElement = useActiveElement()

function jumpUnlessOverlay(step: JumpStep) {
  return () => {
    if (document.querySelector(OPEN_OVERLAY) === null) jumpToMissing(step)
  }
}

defineShortcuts(
  computed(() =>
    canEditValues.value && !isFocusInsideOverlay(activeElement.value)
      ? {
          [shortcutName(MATRIX_KEYS.nextMissing)]: jumpUnlessOverlay(1),
          [shortcutName(MATRIX_KEYS.previousMissing)]: jumpUnlessOverlay(-1),
        }
      : {},
  ),
)

function focusCell(cell: CellRef) {
  const selector = `[data-matrix-cell][data-key="${CSS.escape(cell.key)}"][data-code="${CSS.escape(cell.code)}"]`
  nextTick(() =>
    rootElement.value?.querySelector<HTMLElement>(selector)?.focus(),
  )
}

function onGridKeydown(event: KeyboardEvent) {
  focusNeighbourCell(event, rootElement.value)
}

async function overrideKey(row: FlatTranslationRow) {
  panel.seedOverride(row)
  await selectWorkspace(DEFAULT_WORKSPACE, { query: { key: row.key } })
}

function inheritedOf(row: FlatTranslationRow, code: string) {
  if (!isDefault.value || !row.inherited) return undefined
  return stringValue(ownValue(row.inherited, code)) || undefined
}

function baseTextOf(row: FlatTranslationRow): string {
  const base = flat.value.defaultLocale
  return rowValue(row, base) || (inheritedOf(row, base) ?? '')
}

function cellProps(row: FlatTranslationRow, column: LanguageCoverage) {
  const { key } = row
  const { code } = column
  const isEditing = editor.isEditing(key, code)
  return {
    value: rowValue(row, code),
    baseValue: baseTextOf(row),
    inherited: inheritedOf(row, code),
    override: isModules.value ? row.overrides?.[code] : undefined,
    isBase: column.isBase,
    editable: canEditValues.value,
    isEditing,
    code,
    initialDraft: editor.initialDraftOf(key, code),
    state: saves.stateOf(at(key, code)),
    failure: saves.failureOf(at(key, code)),
    rowKey: key,
    languageName: column.name,
    isOutdated: row.outdated?.includes(code) ?? false,
    hasIssue: row.issues?.includes(code) ?? false,
    changedElsewhere: isEditing
      ? saves.changedElsewhere(at(key, code))
      : undefined,
  }
}

function discardCell(key: string, code: string) {
  saves.discard(at(key, code))
}

function reviewCell(key: string, code: string) {
  void saves.markReviewed(at(key, code))
}

function hideDone() {
  pinned.value = new Set()
}

useMatrixExport({
  t,
  formatCount,
  flat,
  rows,
  columnCodes,
  order,
  selectedWorkspace,
  isLoaded,
})

watch(
  () => [filters.value, selectedWorkspace.value],
  () => {
    editor.commitEditing()
    pinned.value = new Set()
    view.reset()
  },
  { deep: true },
)

watch([namespaces, () => flat.value.locales.join(',')], () =>
  sanitize(namespaces.value),
)

watch(
  [pageAction, () => isResolved.value && isLoaded.value, isUnknown],
  async ([action, resolved, unknown]) => {
    if (action !== PAGE_ACTIONS.addKey || (!resolved && !unknown)) return
    await clearPageAction()
    if (resolved && canManageKeys.value) await addKey()
  },
  { immediate: true },
)

const endObserver = useIntersectionObserver(
  sentinel,
  (entries) => {
    if (entries.some((entry) => entry.isIntersecting)) view.showMore()
  },
  {
    root: () => (isCompact.value ? null : scroller.value),
    rootMargin: SCROLL_MARGIN,
  },
)

watch(
  () => view.renderedRows.value.length,
  () => {
    endObserver.pause()
    endObserver.resume()
  },
)

const matrixPath = route.path

onBeforeUnmount(() => {
  if (route.path === matrixPath) editor.leaveEditing()
})
</script>

<template>
  <DmsCardPanel
    v-if="!isUnknown"
    ref="root"
    :padded="false"
    class="overflow-hidden"
  >
    <MatrixToolbar
      v-model:filters="filters"
      :counts="counts"
      :languages="targetLanguages"
      :namespaces="namespaces"
      :counted-languages="targets.length"
      :shown-language="todoLanguage"
      :is-compact="isCompact"
    >
      <MatrixColumns
        v-if="!todoLanguage && !isCompact"
        :order="order"
        :languages="languages"
        :can-manage="canManage"
        :settings-link="links.workspaceSettings()"
        @update:order="saveOrder"
        @add="addLanguage()"
      />
    </MatrixToolbar>

    <div
      v-if="isModules"
      class="p-3"
    >
      <DmsNoticeBanner
        tone="warning"
        size="sm"
        icon="i-ph-lock-simple"
        :title="$t('dms_lang.modules_notice.title')"
        :description="$t('dms_lang.modules_notice.override')"
      />
    </div>

    <MatrixDoneBanner
      v-if="doneCount"
      :done-count="doneCount"
      :format-count="formatCount"
      :hide-done="hideDone"
    />

    <DmsEmptyState
      v-if="hasError && !isLoaded"
      variant="error"
      size="lg"
      hatched
      :title="$t('dms_lang.errors.load_title', { name: current?.id ?? '' })"
      :description="$t('dms_lang.errors.load_description')"
      :actions="[
        {
          label: $t('dms_lang.actions.retry'),
          icon: 'i-ph-arrow-clockwise',
          color: 'neutral',
          variant: 'outline',
          loading: isLoading,
          onClick: () => reload(),
        },
      ]"
    />

    <div
      v-else-if="!isLoaded"
      class="divide-default divide-y-thin"
    >
      <div
        v-for="index in SKELETON_ROWS"
        :key="index"
        class="grid grid-cols-4 gap-4 px-4 py-4"
      >
        <USkeleton class="h-4 w-40" />
        <USkeleton class="h-4 w-full" />
        <USkeleton class="h-4 w-full" />
        <USkeleton class="h-4 w-3/4" />
      </div>
    </div>

    <MatrixNoRows
      v-else-if="!rows.length"
      :flat="flat"
      :filters="filters"
      :can-manage-keys="canManageKeys"
      :format-count="formatCount"
      :reset-filters="resetFilters"
      :add-key="addKey"
    />

    <div v-else-if="isCompact && compactColumn">
      <template
        v-for="group in view.rendered.value"
        :key="group.namespace"
      >
        <div class="border-default border-b-thin bg-(--dms-bg-muted) px-4 py-2">
          <MatrixGroupHeader
            :namespace="group.namespace"
            :keys="group.keys"
            :missing="group.missing"
            :collapsed="group.collapsed"
            @toggle="view.toggle(group.namespace)"
          />
        </div>
        <div
          v-for="row in group.shown"
          :key="row.key"
          class="border-default group/row border-b-thin space-y-2 px-4 py-3"
          :data-editing="
            editor.isEditing(row.key, compactColumn.code) || undefined
          "
        >
          <MatrixKeyCell
            :row-key="row.key"
            :is-done="isRowFinished(row)"
            :is-modules="isModules"
            :is-overridden="row.overridden === true"
            :can-override="serverEditable"
            @open="editor.openKey(row.key, compactColumn.code)"
            @override="overrideKey(row)"
          />
          <p
            v-if="
              !compactColumn.isBase &&
              !editor.isEditing(row.key, compactColumn.code)
            "
            class="text-dimmed line-clamp-3 text-xs"
          >
            <PlaceholderText :text="baseTextOf(row)" />
          </p>
          <MatrixCell
            v-bind="cellProps(row, compactColumn)"
            @edit="editor.startEdit"
            @commit="editor.commitCell"
            @cancel="editor.cancelEdit"
            @retry="editor.retryCell"
            @discard="discardCell"
            @escape="editor.escapeFailure"
            @open-panel="editor.openFromCell"
            @review="reviewCell"
            @draft="editor.trackDraft"
          />
        </div>
      </template>
      <div
        v-if="view.hasMore.value"
        ref="sentinel"
        class="h-8"
      />
    </div>

    <div
      v-else
      ref="scroller"
      class="max-h-[70vh] overflow-auto"
    >
      <DmsGridTable
        role="grid"
        :aria-rowcount="rows.length"
        class="w-full table-fixed border-separate border-spacing-0 text-sm"
        :style="{ minWidth: tableMinWidth }"
        @keydown="onGridKeydown"
      >
        <template #thead>
          <tr>
            <th
              class="border-default shadow-edge border-r-thin border-b-thin sticky top-0 left-0 z-30 w-44 bg-(--dms-surface-card) px-4 py-2.5 sm:w-64"
            >
              <DmsEyebrowLabel
                :label="$t('dms_lang.matrix.key')"
                size="xs"
              />
            </th>
            <th
              v-for="column in columns"
              :key="column.code"
              class="border-default border-b-thin border-l-thin sticky top-0 z-20 bg-(--dms-surface-card) px-3 pt-2.5 pb-0"
              :class="todoLanguage ? 'w-112' : 'w-60'"
            >
              <div
                class="font-sans text-sm font-normal tracking-normal normal-case"
              >
                <MatrixLanguageHeader
                  :column="column"
                  :column-siblings="columnSiblings"
                  :format-count="formatCount"
                />
              </div>
            </th>
          </tr>
        </template>
        <template #tbody>
          <template
            v-for="group in view.rendered.value"
            :key="group.namespace"
          >
            <tr>
              <td
                :colspan="columns.length + 1"
                class="border-default border-b-thin bg-(--dms-bg-muted) py-1.5"
              >
                <div class="sticky left-0 inline-block px-4">
                  <MatrixGroupHeader
                    :namespace="group.namespace"
                    :keys="group.keys"
                    :missing="group.missing"
                    :collapsed="group.collapsed"
                    @toggle="view.toggle(group.namespace)"
                  />
                </div>
              </td>
            </tr>
            <tr
              v-for="row in group.shown"
              :key="row.key"
              class="group/row align-top"
            >
              <td
                class="border-default group-hover/row:bg-elevated/30 shadow-edge border-r-thin border-b-thin sticky left-0 z-10 bg-(--dms-surface-card) px-4 py-2.5"
              >
                <MatrixKeyCell
                  :row-key="row.key"
                  :is-done="isRowFinished(row)"
                  :is-modules="isModules"
                  :is-overridden="row.overridden === true"
                  :can-override="serverEditable"
                  @open="editor.openKey(row.key)"
                  @override="overrideKey(row)"
                />
              </td>
              <td
                v-for="(column, columnIndex) in columns"
                :key="column.code"
                :data-row="rowIndex.get(row.key)"
                :data-col="columnIndex"
                :data-editing="
                  editor.isEditing(row.key, column.code) || undefined
                "
                class="border-default group-hover/row:bg-elevated/30 border-b-thin border-l-thin px-1.5 py-1"
              >
                <MatrixCell
                  v-bind="cellProps(row, column)"
                  @edit="editor.startEdit"
                  @commit="editor.commitCell"
                  @cancel="editor.cancelEdit"
                  @retry="editor.retryCell"
                  @discard="discardCell"
                  @escape="editor.escapeFailure"
                  @open-panel="editor.openFromCell"
                  @review="reviewCell"
                  @draft="editor.trackDraft"
                />
              </td>
            </tr>
          </template>
        </template>
      </DmsGridTable>
      <div
        v-if="view.hasMore.value"
        ref="sentinel"
        class="h-8"
      />
    </div>

    <MatrixFooter
      v-if="isLoaded"
      :counts="counts"
      :counted-label="countedLabel"
      :can-edit-values="canEditValues"
      :is-compact="isCompact"
      :format-count="formatCount"
    />
  </DmsCardPanel>
</template>
