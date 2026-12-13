// Dictionary-free i18n helpers. Client components import from here so the
// en/kn dictionaries stay out of their bundles; ./index.ts re-exports all of it.

export type Lang = "en" | "kn"
export const LANG_COOKIE = "ms_lang"
export const DEFAULT_LANG: Lang = "en"
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export function parseLang(value: string | undefined | null): Lang {
  return value === "kn" ? "kn" : DEFAULT_LANG
}

/** Replace {name} placeholders. Unknown placeholders are left as-is. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}
