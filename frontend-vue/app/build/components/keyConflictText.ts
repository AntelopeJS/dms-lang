import type {
  KeyPathConflict,
  MessageTranslate,
} from '../../utils/translations'

export const KEY_CONFLICT_LABELS: Record<KeyPathConflict['kind'], string> = {
  exists: 'dms_lang.key_add.path_taken',
  namespace: 'dms_lang.key_add.path_namespace_conflict',
  leafParent: 'dms_lang.key_add.path_parent_conflict',
}

export const MODULE_CONFLICT_LABELS: Record<KeyPathConflict['kind'], string> = {
  exists: 'dms_lang.key_rename.module_key',
  namespace: 'dms_lang.key_add.module_namespace',
  leafParent: 'dms_lang.key_add.module_parent',
}

export function keyConflictText(
  path: string,
  found: KeyPathConflict | null,
  labels: Record<KeyPathConflict['kind'], string>,
  t: MessageTranslate,
): string {
  if (!found) return ''
  const example = found.keys[0] ?? ''
  return t(
    labels[found.kind],
    {
      path,
      parent: example,
      example,
      count: found.keys.length,
    },
    found.keys.length,
  )
}
