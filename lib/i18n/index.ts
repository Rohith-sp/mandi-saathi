// Pure i18n core: safe to import from server and client components.
// The server-only cookie reader lives in ./server.ts. Client components that do
// not need a dictionary should import from ./core to keep en/kn out of the bundle.
import { en, type Dict } from "./en"
import { kn } from "./kn"
import type { Lang } from "./core"

export { DEFAULT_LANG, LANG_COOKIE, LANG_COOKIE_MAX_AGE, fmt, parseLang, type Lang } from "./core"
export type { Dict }

export function getDict(lang: Lang): Dict {
  return lang === "kn" ? kn : en
}
