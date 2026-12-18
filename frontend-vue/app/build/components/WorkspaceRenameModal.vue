<script setup lang="ts">
import { useI18nWorkspaces } from '../../composables/translation/useI18nWorkspaces'
import { useLangLinks } from '../../composables/translation/useLangLinks'
import { useMutationToast } from '../../composables/translation/useMutationToast'
import { useWorkspaceNameCheck } from '../../composables/translation/useWorkspaceNameCheck'
import FormFieldRow from './form/FormFieldRow.vue'
import FormRows from './form/FormRows.vue'

interface Props {
  workspace: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ close: [workspace: string | null] }>()

const { renameWorkspace } = useI18nWorkspaces()
const { tryMutate } = useMutationToast()
const links = useLangLinks()

const isOpen = ref(true)
const name = ref(props.workspace)
const isSubmitting = ref(false)
const check = useWorkspaceNameCheck(name, props.workspace)

function close(workspace: string | null) {
  isOpen.value = false
  emit('close', workspace)
}

async function submit() {
  if (!check.isValid.value || isSubmitting.value) return
  isSubmitting.value = true
  check.freeze()
  const id = check.normalized.value
  const ok = await tryMutate(() => renameWorkspace(props.workspace, id))
  if (!ok) {
    check.thaw()
    isSubmitting.value = false
    return
  }
  close(id)
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="$t('dms_lang.workspace_rename.title', { name: props.workspace })"
    :description="$t('dms_lang.workspace_rename.description')"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="(open: boolean) => !open && close(null)"
  >
    <template #body>
      <form
        class="space-y-4"
        novalidate
        @submit.prevent="submit"
      >
        <FormRows has-required>
          <FormFieldRow
            :label="$t('dms_lang.workspace_name.label')"
            :help="check.isError.value ? undefined : check.message.value"
            :error="check.isError.value ? check.message.value : null"
            required
          >
            <template #default="{ id }">
              <DmsInputText
                :id="id"
                v-model="name"
                autofocus
                class="w-full"
              />
            </template>
          </FormFieldRow>
        </FormRows>
        <div
          class="border-default border-thin space-y-2 rounded-md px-3 py-2.5"
        >
          <div>
            <DmsEyebrowLabel
              :label="$t('dms_lang.workspace_rename.before')"
              size="xs"
            />
            <code class="text-muted font-mono text-xs break-all">
              {{ links.publicLocaleUrl(props.workspace) }}
            </code>
          </div>
          <UIcon
            name="i-ph-arrow-down"
            class="text-dimmed size-3.5"
          />
          <div>
            <DmsEyebrowLabel
              :label="$t('dms_lang.workspace_rename.after')"
              size="xs"
            />
            <code class="text-highlighted font-mono text-xs break-all">
              {{
                links.publicLocaleUrl(check.normalized.value || props.workspace)
              }}
            </code>
          </div>
        </div>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :label="$t('dms_lang.actions.cancel')"
          :disabled="isSubmitting"
          @click="close(null)"
        />
        <UButton
          color="warning"
          :loading="isSubmitting"
          :disabled="!check.isValid.value"
          :label="$t('dms_lang.workspace_rename.submit')"
          @click="submit"
        />
      </div>
    </template>
  </UModal>
</template>
