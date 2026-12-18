/**
 * Bolna post-call extractions arrive nested by category, each value an object with the
 * answer in `objective` (or `subjective` for free text):
 *   { all_result: { has_kcc: { objective: "yes", ... } } }
 * A flat { has_kcc: "yes" } also works. Same logic as call-complete's helper, kept here
 * because that helper is private to its route file.
 */
export function answerOf(value: unknown): unknown {
  if (value && typeof value === "object") {
    const v = value as { objective?: unknown; subjective?: unknown }
    return v.objective ?? v.subjective
  }
  return value
}

/** Pick `keys` out of a flat or category-nested extraction payload. */
export function flattenExtractions(data: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!data || typeof data !== "object") return {}
  const source = data as Record<string, unknown>
  const groups = [
    source,
    ...Object.values(source).filter((v): v is Record<string, unknown> => !!v && typeof v === "object"),
  ]
  const flat: Record<string, unknown> = {}
  for (const key of keys) {
    const group = groups.find((g) => key in g)
    if (group) flat[key] = answerOf(group[key])
  }
  return flat
}
