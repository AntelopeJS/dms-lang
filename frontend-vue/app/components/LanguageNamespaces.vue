<script setup lang="ts">
import { useLangFormat } from '../composables/translation/useLangFormat'
import { useLanguageQueue } from '../composables/translation/useLanguageQueue'
import { useWorkspaceContext } from '../composables/translation/useWorkspaceContext'
import {
  useWorkspaceFlat,
  useWorkspaceFlatSync,
} from '../composables/translation/useWorkspaceFlat'
import { coverageTone } from '../utils/coverage'

const { isLoaded } = useWorkspaceFlat()
useWorkspaceFlatSync()
const { isUnknown } = useWorkspaceContext()
const { formatCount } = useLangFormat()
const { namespace, namespaceProgress, exists, isBase } = useLanguageQueue()

function scope(target: string) {
  namespace.value = namespace.value === target ? '' : target
}
</script>

<template>
  <DmsCardPanel
    v-if="!isUnknown && ((exists && !isBase) || !isLoaded)"
    :padded="false"
    :title="$t('dms_lang.language_namespaces.title')"
  >
    <template
      v-if="namespace"
      #actions
    >
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-ph-x"
        :label="$t('dms_lang.language_namespaces.clear')"
        @click="namespace = ''"
      />
    </template>
    <div
      v-if="!isLoaded"
      class="space-y-2 p-4"
    >
      <USkeleton
        v-for="index in 5"
        :key="index"
        class="h-6 w-full"
      />
    </div>
    <ul
      v-else
      class="divide-default divide-y-thin"
    >
      <li
        v-for="entry in namespaceProgress"
        :key="entry.namespace"
      >
        <DmsRowButton
          class="px-4 py-2.5"
          :class="namespace === entry.namespace ? 'bg-primary/10' : ''"
          :aria-pressed="namespace === entry.namespace"
          @click="scope(entry.namespace)"
        >
          <span
            class="grid flex-1 grid-cols-[minmax(0,1fr)_5rem_3rem_3rem] items-center gap-3"
          >
            <span class="text-highlighted truncate font-label text-xs">
              {{ entry.namespace }}
            </span>
            <DmsMeterBar
              :value="entry.coverage"
              :max="100"
              format="none"
              size="xs"
              :tone="coverageTone(entry.coverage)"
            />
            <span class="text-muted text-right font-label text-xs">
              {{ entry.coverage }}%
            </span>
            <span
              class="text-right font-label text-xs font-semibold"
              :class="entry.missing ? 'text-warning' : 'text-dimmed'"
            >
              {{ formatCount(entry.missing) }}
            </span>
          </span>
        </DmsRowButton>
      </li>
    </ul>
    <template
      v-if="isLoaded"
      #footer
    >
      <p class="text-dimmed flex items-center gap-1.5 text-xs">
        <UIcon
          name="i-ph-info"
          class="size-3.5"
        />
        {{ $t('dms_lang.language_namespaces.hint') }}
      </p>
    </template>
  </DmsCardPanel>
</template>
