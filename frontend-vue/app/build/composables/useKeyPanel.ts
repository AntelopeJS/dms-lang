import { ownValue } from '../../utils/ownValue.ts'
import type { Ref } from 'vue'
import { useDmsRouter, useDmsState } from '#dms/frontend-module'
import type { DrawerRowHeader } from '#dms-ui/app/composables/containers/types'
import type { FlatTranslationRow, KeyPanelHeader } from '../../types/lang'
import KeyEditorDrawer from '../components/KeyEditorDrawer.vue'
import KeyStatus from '../components/KeyStatus.vue'
import type { HandedText } from '../../utils/keySaves'
import { NAMESPACE_SEPARATOR } from '../../utils/translations'
import type { CellHold } from './useCellSaves'
import { useI18nWorkspaces } from '../../composables/translation/useI18nWorkspaces.ts'
import { linkWithQuery } from '../../composables/translation/useLangLinks.ts'
import { useWorkspaceFlat } from '../../composables/translation/useWorkspaceFlat.ts'
import { useWorkspaceRoute } from '../../composables/translation/useWorkspaceRoute.ts'

export interface PanelRequest {
  key: string
  /** The language to put the cursor in. */
  focusLocale?: string
  /** Text typed in a cell and not saved yet: the panel takes it over. */
  initialDrafts?: Record<string, HandedText>
}

export interface PanelOptions {
  /** The keys the panel steps through with previous / next. */
  keys: () => string[]
  editable: () => boolean
  manageKeys: () => boolean
  /** Whether the panel offers to override a read-only module key. */
  canOverride: () => boolean
  /** A read-only module key the panel offers to override. */
  onOverride: (key: string) => void
  /** Texts the panel could not save as it closed: they wait in their cells. */
  onKeep: (holds: CellHold[]) => void
  /** Whether the workspace holds the key, in any of its languages. */
  isKnown?: (key: string) => boolean
  /** A link names a key the workspace does not hold: the panel stays closed. */
  onUnknown?: (key: string) => void
}

type DrawerOverlay = ReturnType<ReturnType<typeof useDrawer>['open']>
interface PanelProps {
  keys: string[]
  startIndex: number
  workspace: string
  editable: boolean
  manageKeys: boolean
  canOverride: boolean
  seed: FlatTranslationRow | undefined
  focusLocale: string | undefined
  initialDrafts: Record<string, HandedText> | undefined
  onNavigate: (key: string) => void
  onOverride: (key: string) => void
  onKeep: (holds: CellHold[]) => void
  onHeader: (header: KeyPanelHeader) => void
  open: boolean
}

interface PendingSwitch {
  key: string
  settle: (isShown: boolean) => void
}

interface PanelState {
  shownWorkspace: string
  drawer: DrawerOverlay | null
  /** The props the open panel's body was last given. */
  props: Partial<PanelProps>
  pendingSwitch: PendingSwitch | null
  isDisposed: boolean
}

type OverrideSeeds = Ref<Record<string, FlatTranslationRow>>

interface PanelContext {
  options: PanelOptions
  drawers: ReturnType<typeof useDrawer>
  router: ReturnType<typeof useDmsRouter>
  route: ReturnType<typeof useWorkspaceRoute>['route']
  seeds: OverrideSeeds
  workspace: Ref<string>
  shownKey: Ref<string>
  state: PanelState
}

const KEY_QUERY = 'key'
const DRAWER_DIRECTION = 'right'
const DRAWER_ID = 'dms-lang-key-panel'
const POSITION_LABEL = '$dms_lang.drawer.position'

const KEY_LOOK = {
  titleClass: 'font-label',
  titleBreakAfter: NAMESPACE_SEPARATOR,
  subtitleClass: 'font-label',
} as const

/** The DMS row header of a key just opened, before its body hands it over. */
function openingRowHeader(key: string): DrawerRowHeader {
  return { title: key, ...KEY_LOOK }
}

/**
 * The DMS row header for the key the body shows: the key, its place among
 * the matrix's keys, previous / next and J / K, its namespaces and status.
 * A key opened off the list has no place in it, so no steps.
 */
function rowHeaderOf(header: KeyPanelHeader): DrawerRowHeader {
  return {
    title: header.key,
    ...KEY_LOOK,
    subtitle: header.crumbs || undefined,
    component: KeyStatus,
    componentOptions: {
      missingCount: header.missingCount,
      issueCount: header.issueCount,
      placeholders: header.placeholders,
    },
    ...(header.index >= 0 && {
      positionLabel: POSITION_LABEL,
      navigation: {
        index: header.index,
        total: header.total,
        hasPrev: header.hasPrevious,
        hasNext: header.hasNext,
        prev: header.previous,
        next: header.next,
      },
    }),
  }
}

function linkWithKey(context: PanelContext, key: string | undefined): string {
  const { route } = context
  return linkWithQuery(route.path, { ...route.query, [KEY_QUERY]: key })
}

function seed(
  seeds: OverrideSeeds,
  key: string,
  texts: FlatTranslationRow['values'],
) {
  seeds.value = {
    ...seeds.value,
    [key]: { key, values: { ...texts }, inherited: { ...texts } },
  }
}

function useSeedState(): OverrideSeeds {
  return useDmsState('dms-lang-override-seeds', () => ({}))
}

/**
 * Hands a module key over to the key panel of the project files, which do
 * not hold it until it is overridden: call it before going there.
 */
export function useOverrideSeed() {
  const seeds = useSeedState()
  return (row: FlatTranslationRow) => seed(seeds, row.key, row.values)
}

function dropSeed(context: PanelContext, key: string) {
  if (!ownValue(context.seeds.value, key)) return
  context.seeds.value = Object.fromEntries(
    Object.entries(context.seeds.value).filter(([seed]) => seed !== key),
  )
}

function propsFor(context: PanelContext, request: PanelRequest) {
  const { options } = context
  const keys = options.keys()
  const index = keys.indexOf(request.key)
  return {
    keys: index < 0 ? [request.key] : keys,
    startIndex: Math.max(index, 0),
    workspace: context.workspace.value,
    editable: options.editable(),
    manageKeys: options.manageKeys(),
    canOverride: options.canOverride(),
    seed: ownValue(context.seeds.value, request.key),
    focusLocale: request.focusLocale,
    initialDrafts: request.initialDrafts,
    onNavigate: (key: string) => onNavigate(context, key),
    onOverride: options.onOverride,
    onKeep: options.onKeep,
    onHeader: (header: KeyPanelHeader) =>
      context.state.drawer?.patch({ rowHeader: rowHeaderOf(header) }),
  }
}

/** Changes some of the open panel's props, keeping the others. */
function patchPanel(context: PanelContext, props: Partial<PanelProps>) {
  const { state } = context
  state.props = { ...state.props, ...props }
  state.drawer?.patch({ componentOptions: state.props })
}

/** Asks the open panel to save what it can and close (see its `open`). */
function closePanel(context: PanelContext) {
  patchPanel(context, { open: false })
}

function settleSwitch(context: PanelContext, shown: string | null) {
  const pending = context.state.pendingSwitch
  context.state.pendingSwitch = null
  pending?.settle(pending.key === shown)
}

function switchKey(
  context: PanelContext,
  request: PanelRequest,
): Promise<boolean> {
  return new Promise((settle) => {
    context.state.pendingSwitch = { key: request.key, settle }
    patchPanel(context, propsFor(context, request))
  })
}

function show(context: PanelContext, request: PanelRequest): Promise<boolean> {
  const { state } = context
  state.shownWorkspace = context.workspace.value
  settleSwitch(context, null)
  if (state.drawer && request.key === context.shownKey.value) {
    patchPanel(context, propsFor(context, request))
    return Promise.resolve(true)
  }
  if (state.drawer) return switchKey(context, request)
  context.shownKey.value = request.key
  state.props = propsFor(context, request)
  state.drawer = context.drawers.open({
    direction: DRAWER_DIRECTION,
    containerId: DRAWER_ID,
    sizeKey: DRAWER_ID,
    title: request.key,
    rowHeader: openingRowHeader(request.key),
    component: KeyEditorDrawer,
    componentOptions: state.props,
  })
  void state.drawer.result.then(() => onClosed(context))
  return Promise.resolve(true)
}

async function open(
  context: PanelContext,
  request: PanelRequest,
): Promise<boolean> {
  if (context.state.drawer) return show(context, request)
  void show(context, request)
  if (context.route.query[KEY_QUERY] === request.key) return true
  await context.router.push(linkWithKey(context, request.key))
  return true
}

function onNavigate(context: PanelContext, key: string) {
  context.shownKey.value = key
  context.state.drawer?.patch({ title: key })
  settleSwitch(context, key)
  if (context.route.query[KEY_QUERY] !== key)
    void context.router.replace(linkWithKey(context, key))
}

function onClosed(context: PanelContext) {
  const { state, route } = context
  state.drawer = null
  state.props = {}
  settleSwitch(context, null)
  if (!state.isDisposed) dropSeed(context, context.shownKey.value)
  context.shownKey.value = ''
  if (state.isDisposed || !route.query[KEY_QUERY]) return
  void context.router.replace(linkWithKey(context, undefined))
}

function isOpenable(context: PanelContext, key: string): boolean {
  const { options } = context
  if (ownValue(context.seeds.value, key) || options.isKnown?.(key) !== false)
    return true
  options.onUnknown?.(key)
  return false
}

function followQuery(context: PanelContext, key: string) {
  if (!key) return closePanel(context)
  if (key === context.shownKey.value || !isOpenable(context, key)) return
  void show(context, { key })
}

function followWorkspace(context: PanelContext, workspace: string) {
  const { drawer, shownWorkspace } = context.state
  const shownKey = context.shownKey.value
  if (!drawer || !shownKey || shownWorkspace === workspace) return
  if (!isOpenable(context, shownKey)) return closePanel(context)
  void show(context, { key: shownKey })
}

function patchRights(context: PanelContext) {
  const { options } = context
  if (!context.state.drawer) return
  patchPanel(context, {
    editable: options.editable(),
    manageKeys: options.manageKeys(),
    canOverride: options.canOverride(),
  })
}

function watchPanel(context: PanelContext) {
  const { isLoaded, flat } = useWorkspaceFlat()
  const { options, route } = context
  watch(
    [() => route.query[KEY_QUERY] ?? '', isLoaded],
    ([key, loaded]) => loaded && followQuery(context, key),
    { immediate: true },
  )
  watch(
    [context.workspace, isLoaded],
    ([workspace, loaded]) => loaded && followWorkspace(context, workspace),
  )
  watch(
    () =>
      flat.value.rows.find((row) => row.key === context.shownKey.value)
        ?.inherited,
    (inherited) => {
      if (context.shownKey.value && inherited && Object.keys(inherited).length)
        seed(context.seeds, context.shownKey.value, inherited)
    },
  )
  watch([options.editable, options.manageKeys, options.canOverride], () =>
    patchRights(context),
  )
}

/**
 * The key panel of the matrix: one panel at a time (opening another key
 * moves the open panel to it), and the key it shows in the URL (`?key=`), so
 * a link or a refresh opens it again and the browser's Back button closes it.
 * J and K step to the next and previous key while it is open (the DMS row
 * header's).
 * The open panel may refuse another key (one of its fields waits for a
 * choice): `open` tells whether it took the key, so nothing handed over is
 * dropped before it did.
 */
export function useKeyPanel(options: PanelOptions) {
  const context: PanelContext = {
    options,
    drawers: useDrawer(),
    router: useDmsRouter(),
    route: useWorkspaceRoute().route,
    seeds: useSeedState(),
    workspace: useI18nWorkspaces().selectedWorkspace,
    shownKey: ref(''),
    state: {
      shownWorkspace: '',
      drawer: null,
      props: {},
      pendingSwitch: null,
      isDisposed: false,
    },
  }
  watchPanel(context)
  onBeforeUnmount(() => {
    context.state.isDisposed = true
    closePanel(context)
  })
  return {
    open: (request: PanelRequest) => open(context, request),
    seedOverride: useOverrideSeed(),
  }
}
