/** The value `table` holds under `key` itself, never one inherited from `Object.prototype`. */
export function ownValue<V>(
  table: Readonly<Record<string, V>> | undefined,
  key: string,
): V | undefined {
  return table !== undefined && Object.hasOwn(table, key)
    ? table[key]
    : undefined;
}
