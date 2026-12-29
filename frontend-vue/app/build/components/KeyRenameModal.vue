<script setup lang="ts">
import { useI18nWorkspaces } from '../../composables/translation/useI18nWorkspaces'
import { useMutationToast } from '../../composables/translation/useMutationToast'
import { useWorkspaceFlat } from '../../composables/translation/useWorkspaceFlat'
import { isValidKeyPath, keyPathConflict } from '../../utils/translations'
import {
  KEY_CONFLICT_LABELS,
  MODULE_CONFLICT_LABELS,
  keyConflictText,
} from './keyConflictText'
import FormFieldRow from './form/FormFieldRow.vue'
import FormRows from './form/FormRows.vue'

interface Props {
  workspace: string
  path: string
  languageCount: number
  existingKeys: string[]
  /** Project files only: the keys the installed modules provide. */
  moduleKeys?: string[]
}

interface Emits {
  close: [newPath: string | null]
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const { t } = useI18n()
const { errorMessage } = useMutationToast()
const { renameKey } = useI18nWorkspaces()
const { applyRow } = useWorkspaceFlat()

const newPath = ref(props.path)
const isSubmitting = ref(false)
const submitError = ref('')

const trimmed = computed(() => newPath.value.trim())
const otherKeys = computed(() =>
  props.existingKeys.filter((key) => key !== props.path),
)

/** What is wrong with the path itself: a request that failed can be sent again. */
const pathProblem = computed(() => {
  if (trimmed.value === props.path) return ''
  if (!isValidKeyPath(trimmed.value)) return t('dms_lang.key_add.path_invalid')
  return (
    keyConflictText(
      trimmed.value,
      keyPathConflict(trimmed.value, otherKeys.value),
      KEY_CONFLICT_LABELS,
      t,
    ) ||
    keyConflictText(
      trimmed.value,
      keyPathConflict(trimmed.value, props.moduleKeys ?? []),
      MODULE_CONFLICT_LABELS,
      t,
    )
  )
})
const error = computed(() => pathProblem.value || submitError.value)
const isValid = computed(
  () => trimmed.value !== props.path && !pathProblem.value,
)

watch(trimmed, () => (submitError.value = ''))

async function submit() {
  if (!isValid.value || isSubmitting.value) return
  isSubmitting.value = true
  submitError.value = ''
  const target = trimmed.value
  try {
    const response = await renameKey(props.workspace, props.path, target)
    applyRow(props.workspace, props.path, response)
    emit('close', target)
  } catch (failure) {
    submitError.value = errorMessage(failure)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <UModal
    :dismissible="!isSubmitting"
    :close="{ disabled: isSubmitting }"
    :title="$t('dms_lang.key_rename.title')"
    :description="$t('dms_lang.key_rename.description', props.languageCount)"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="(open: boolean) => !open && emit('close', null)"
  >
    <template #body>
      <form
        novalidate
        @submit.prevent="submit"
      >
        <FormRows has-required>
          <FormFieldRow :label="$t('dms_lang.key_rename.current')">
            <template #default="{ id }">
              <DmsInputText
                :id="id"
                :model-value="props.path"
                disabled
                class="w-full"
                :ui="{ base: 'font-label' }"
              />
            </template>
          </FormFieldRow>
          <FormFieldRow
            :label="$t('dms_lang.key_rename.new')"
            :help="
              error
                ? undefined
                : $t('dms_lang.key_rename.help', { path: props.path })
            "
            :error="error || null"
            required
          >
            <template #default="{ id }">
              <DmsInputText
                :id="id"
                v-model="newPath"
                autofocus
                class="w-full"
                :ui="{ base: 'font-label' }"
              />
            </template>
          </FormFieldRow>
        </FormRows>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :label="$t('dms_lang.actions.cancel')"
          :disabled="isSubmitting"
          @click="emit('close', null)"
        />
        <UButton
          :loading="isSubmitting"
          :disabled="!isValid"
          :label="$t('dms_lang.key_rename.submit')"
          @click="submit"
        />
      </div>
    </template>
  </UModal>
</template>
