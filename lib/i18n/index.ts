// Pure i18n core: safe to import from server and client components.
// The server-only cookie reader lives in ./server.ts.
import { en, type Dict } from "./en"
import { kn } from "./kn"

export type Lang = "en" | "kn"
export const LANG_COOKIE = "ms_lang"
export const DEFAULT_LANG: Lang = "en"
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export type { Dict }

export function parseLang(value: string | undefined | null): Lang {
  return value === "kn" ? "kn" : DEFAULT_LANG
}

export function getDict(lang: Lang): Dict {
  return lang === "kn" ? kn : en
}

/** Replace {name} placeholders. Unknown placeholders are left as-is. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}
