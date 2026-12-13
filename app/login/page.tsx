import { getT } from "@/lib/i18n/server"
import { LoginForm } from "./login-form"

export default async function LoginPage() {
  const { lang, t } = await getT()
  return <LoginForm lang={lang} t={t} />
}
