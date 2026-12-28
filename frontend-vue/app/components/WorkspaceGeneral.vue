<script setup lang="ts">
import { useLanguageActions } from '../composables/translation/useLanguageActions'
import { useLocaleNames } from '../composables/translation/useLocaleNames'
import { useI18nWorkspaces } from '../composables/translation/useI18nWorkspaces'
import { useWorkspaceActions } from '../composables/translation/useWorkspaceActions'
import { useWorkspaceTypes } from '../composables/translation/useWorkspaceTypes'
import { useWorkspaceContext } from '../composables/translation/useWorkspaceContext'
import { useWorkspaceRoute } from '../composables/translation/useWorkspaceRoute'
import UButton from '@nuxt/ui/components/Button.vue'
import type { WorkspaceType } from '../types/lang'
import type { SaveState } from '../utils/keySaves'
import LocaleTile from '../build/components/LocaleTile.vue'
import { useSaveStates } from '../build/composables/useKeySaves'
import { useAfterPress } from '../build/composables/useAfterPress'

/** A setting of the page, each saved on its own. */
type DetailField = 'description' | 'type' | 'base'

const DESCRIPTION_ROWS = 2

const { current, canManage, isAdded, isUnknown, allows } = useWorkspaceContext()
const { fullName } = useLocaleNames()
const { addLanguage, makeBase } = useLanguageActions()
const { updateDetails } = useWorkspaceActions()
const { workspaces } = useI18nWorkspaces()
const { typeItems, typeOf, descriptionMax } = useWorkspaceTypes()
const { route } = useWorkspaceRoute()
const afterPress = useAfterPress()

const workspaceId = computed(() => route.query.workspace ?? '')
const canEditDetails = computed(
  () => canManage.value && allows('editWorkspace'),
)
const canManageLanguages = computed(
  () => canManage.value && allows('manageLanguages'),
)
const kind = computed(() => current.value?.kind ?? 'default')
const baseLocale = computed(() => current.value?.defaultLocale ?? '')
const baseItems = computed(() =>
  (current.value?.locales ?? []).map(({ code }) => ({
    label: `${fullName(code)} · ${code}`,
    value: code,
  })),
)
const saveStates = ref<Record<string, SaveState>>({})
const { stateOf, setState, flashSaved } = useSaveStates(saveStates)
const retries: Partial<Record<DetailField, () => void>> = {}

/** Saves one setting, its state shown next to it and in the header pill. */
async function track(field: DetailField, run: () => Promise<boolean>) {
  retries[field] = () => void track(field, run)
  setState(field, 'saving')
  if (await run()) flashSaved(field)
  else setState(field, 'error')
}

async function changeBase(code: string) {
  setState('base', 'saving')
  if (await makeBase(code)) flashSaved('base')
  else setState('base', 'idle')
}

const baseModel = computed({
  get: () => baseLocale.value,
  set: (code: string) => {
    if (code !== baseLocale.value) void changeBase(code)
  },
})

const description = ref('')
/** The workspace whose description is being typed: Back blurs the field once the URL names another one. */
const typingIn = ref<string | null>(null)
watch(
  () => current.value?.description,
  (text) => {
    const state = stateOf('description')
    if (typingIn.value !== null || state === 'error' || state === 'saving')
      return
    description.value = text ?? ''
  },
  { immediate: true },
)

function saveDescription() {
  const id = typingIn.value ?? workspaceId.value
  typingIn.value = null
  const text = description.value.trim()
  const stored = workspaces.value.find((workspace) => workspace.id === id)
  if (text === (stored?.description ?? '')) {
    if (stateOf('description') === 'error') setState('description', 'idle')
    return
  }
  afterPress(
    () =>
      void track('description', async () => {
        const saved = await updateDetails(id, { description: text || null })
        if (saved && typingIn.value === null)
          description.value = current.value?.description ?? ''
        return saved
      }),
  )
}

function saveType(type: WorkspaceType) {
  void track('type', () => updateDetails(workspaceId.value, { type }))
}

function pickType(type: WorkspaceType | undefined) {
  if (type && type !== current.value?.type) saveType(type)
}

const hasInstantSaves = computed(
  () => canEditDetails.value || canManageLanguages.value,
)

const instantSaveBadge = resolveComponent('DmsInstantSaveBadge')

usePageHeaderActions(() =>
  hasInstantSaves.value
    ? h(instantSaveBadge, {
        state: combineSaveStates(Object.values(saveStates.value)),
      })
    : null,
)
</script>

<template>
  <DmsSectionPanel
    v-if="!isUnknown"
    :title="$t('dms_lang.workspace.general_title')"
    :description="
      isAdded
        ? $t('dms_lang.workspace.general_description')
        : $t(`dms_lang.workspace_kinds.${kind}.description`)
    "
  >
    <DmsFieldRow
      v-if="isAdded"
      layout="form"
      :label="$t('dms_lang.workspace_name.label')"
      :description="$t('dms_lang.workspace.name_help')"
    >
      <DmsInputText
        :model-value="workspaceId"
        readonly
        class="w-full"
        :ui="{ base: 'font-label' }"
      />
    </DmsFieldRow>
    <DmsFieldRow
      v-else
      layout="form"
      :label="$t('dms_lang.workspace.source_label')"
      :description="$t(`dms_lang.workspace.source_help_${kind}`)"
    >
      <code class="text-muted font-mono text-xs break-all">
        {{ $t(`dms_lang.workspace_kinds.${kind}.folder`) }}
      </code>
    </DmsFieldRow>

    <template v-if="isAdded">
      <DmsFieldRow
        layout="form"
        :label="$t('dms_lang.workspace_details.description_label')"
        :description="$t('dms_lang.workspace_details.description_help')"
      >
        <DmsInputTextarea
          v-if="canEditDetails"
          v-model="description"
          :rows="DESCRIPTION_ROWS"
          :maxlength="descriptionMax"
          autoresize
          class="w-full"
          :placeholder="
            $t('dms_lang.workspace_details.description_placeholder')
          "
          @focus="typingIn = workspaceId"
          @blur="saveDescription"
        />
        <p
          v-else
          class="text-highlighted text-sm"
        >
          {{ current?.description || '—' }}
        </p>
        <template #label-extra>
          <DmsSaveStatus
            :state="stateOf('description')"
            @retry="retries.description?.()"
          />
        </template>
      </DmsFieldRow>
      <DmsFieldRow
        layout="form"
        :label="$t('dms_lang.workspace_details.type_label')"
      >
        <DmsSegmentedSelect
          :model-value="current?.type"
          :items="typeItems"
          :disabled="!canEditDetails"
          @update:model-value="(value: unknown) => pickType(typeOf(value))"
        />
        <template #label-extra>
          <DmsSaveStatus
            :state="stateOf('type')"
            @retry="retries.type?.()"
          />
        </template>
      </DmsFieldRow>
    </template>

    <DmsFieldRow
      layout="form"
      :label="$t('dms_lang.workspace.base_label')"
      :description="$t('dms_lang.workspace.base_help')"
    >
      <USkeleton
        v-if="!current"
        class="h-8 w-64"
      />
      <USelect
        v-else-if="canManageLanguages"
        v-model="baseModel"
        :items="baseItems"
        class="w-full max-w-xs"
      >
        <template #leading>
          <LocaleTile
            :code="baseLocale"
            size="sm"
            is-base
          />
        </template>
      </USelect>
      <span
        v-else
        class="text-highlighted inline-flex items-center gap-2 text-sm"
      >
        <LocaleTile
          :code="baseLocale"
          size="sm"
          is-base
        />
        {{ fullName(baseLocale) }}
        <span class="text-dimmed font-label text-xs">
          {{ baseLocale }}
        </span>
      </span>
      <template #label-extra>
        <DmsSaveStatus :state="stateOf('base')" />
      </template>
    </DmsFieldRow>

    <DmsFieldRow
      v-if="canManageLanguages"
      layout="inline"
      :label="$t('dms_lang.workspace.languages_label')"
      :description="
        $t(`dms_lang.workspace_kinds.${kind}.files`, { name: workspaceId })
      "
    >
      <UButton
        icon="i-ph-plus"
        color="neutral"
        variant="outline"
        size="sm"
        :label="$t('dms_lang.languages.add')"
        @click="addLanguage()"
      />
    </DmsFieldRow>
  </DmsSectionPanel>
</template>
