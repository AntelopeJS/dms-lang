/** `template` with its `{{query.name}}` tokens set to the page query's values, as the DMS fills an action target. */
export function filled(
  template: string,
  query: Record<string, string>,
): string {
  return template.replace(/\{\{query\.(\w+)\}\}/g, (_token, name: string) =>
    Object.hasOwn(query, name) ? query[name] : "",
  );
}
