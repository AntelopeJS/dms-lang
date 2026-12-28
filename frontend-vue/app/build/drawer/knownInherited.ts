import type { Ref } from 'vue'
import type { FlatTranslationRow } from '../../types/lang'

interface KnownInherited {
  key: string
  inherited: FlatTranslationRow['inherited']
}

/**
 * The module texts of the key shown, by its path: they stay known once the
 * project's own row of the key is gone.
 */
export function useKnownInherited(
  row: Readonly<Ref<FlatTranslationRow | undefined>>,
) {
  const known = ref<KnownInherited | null>(null)
  watch(
    row,
    (stored) => {
      if (stored?.inherited && Object.keys(stored.inherited).length)
        known.value = { key: stored.key, inherited: stored.inherited }
    },
    { immediate: true },
  )
  return (path: string) =>
    known.value?.key === path ? known.value.inherited : undefined
}
