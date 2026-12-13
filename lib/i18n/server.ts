import "server-only"
import { cookies } from "next/headers"
import { LANG_COOKIE, getDict, parseLang, type Dict, type Lang } from "./index"

export async function getLang(): Promise<Lang> {
  const store = await cookies()
  return parseLang(store.get(LANG_COOKIE)?.value)
}

/** Language and dictionary for the current request (server components). */
export async function getT(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang()
  return { lang, t: getDict(lang) }
}
