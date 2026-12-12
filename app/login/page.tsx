"use client"

import { useEffect, useState } from "react"
import { createBrowserClient } from "@/lib/supabase/browser"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { DEMO_LOGIN } from "@/lib/demo-login"

function describeAuthError(err: { message: string; status?: number }): string {
  const msg = err.message.toLowerCase()
  if (err.status === 429 || msg.includes("rate limit")) {
    return "Supabase's built-in email service is rate limited (about 2 per hour). Use password sign-in, or wait and retry."
  }
  if (msg.includes("invalid login credentials")) {
    return "Wrong email or password."
  }
  if (msg.includes("email not confirmed")) {
    return "This account's email is not confirmed. Confirm it in Supabase → Authentication → Users."
  }
  if (
    msg.includes("signups not allowed") ||
    msg.includes("signup") ||
    msg.includes("otp_disabled")
  ) {
    return "Sign-ups are disabled for this project. Ask the FPO admin to create the account."
  }
  return err.message
}

export default function LoginPage() {
  const router = useRouter()
  const [mode, setMode] = useState<"magic" | "password">("magic")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  const supabase = createBrowserClient()

  // /auth/callback redirects here with ?error=link_invalid when the code
  // exchange fails (expired link, or opened in another browser).
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error")
    if (code === "link_invalid") {
      setError("That login link is invalid or expired. Request a new one in this browser.")
    }
  }, [])

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    const { error: err } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        // Operators are provisioned by the FPO admin; never self-sign-up.
        shouldCreateUser: false,
      },
    })

    setLoading(false)

    if (err) {
      setError(describeAuthError(err))
      return
    }

    setSent(true)
  }

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    const { error: err } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (err) {
      setLoading(false)
      setError(describeAuthError(err))
      return
    }

    router.push("/requests")
    router.refresh()
  }

  const inputCls =
    "h-11 w-full rounded-lg border border-input-line bg-white px-3 text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary"
  const tabCls = (active: boolean) =>
    `min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors ${
      active ? "bg-primary text-white" : "text-muted hover:bg-section"
    }`

  return (
    <div className="min-h-screen bg-white md:grid md:grid-cols-2">
      <div className="bg-ink px-6 py-10 text-on-dark md:flex md:flex-col md:justify-center md:px-14">
        <Link href="/" className="mb-6 flex w-fit items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary font-heading text-sm font-bold">
            MS
          </span>
          <span className="font-heading text-lg font-semibold">Mandi Saathi</span>
        </Link>
        <h1 className="font-heading text-3xl font-bold leading-tight md:text-4xl">
          See what each selling option leaves in the farmer&apos;s hand.
        </h1>
        <ul className="mt-6 space-y-3 text-sm text-on-dark-muted md:text-base">
          <li>Farmer sale requests from your FPO, in one list.</li>
          <li>Nearby farmers pooled for shared trucks and warehouses.</li>
          <li>Latest mandi prices with freshness shown.</li>
        </ul>
      </div>

      <div className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-ink">
            ← Back to home
          </Link>
          <h2 className="font-heading text-2xl font-bold text-ink">Operator sign in</h2>
          <p className="mt-1 text-sm text-muted-2">FPO Operator Dashboard</p>

          {sent ? (
            <div className="mt-6 space-y-4">
              <div role="status" className="rounded-lg border border-line bg-primary-tint p-4 text-sm text-ink">
                Login link sent to <span className="font-medium">{email}</span>.
                Open it in this browser to continue.
              </div>
              <button
                type="button"
                onClick={() => {
                  setSent(false)
                  setPassword("")
                }}
                className="min-h-11 w-full rounded-lg border border-input-line font-medium text-ink hover:bg-section"
              >
                Back to login
              </button>
            </div>
          ) : (
            <>
              <div className="mt-6 rounded-lg border border-line bg-section p-4 text-sm">
                <p className="m-0 font-semibold text-ink">Try the demo dashboard</p>
                <p className="m-0 mt-1 text-muted-2">Sample data, read-only. FPO operators use their own login below.</p>
                <dl className="m-0 mt-3 grid grid-cols-[5.5rem_1fr] gap-y-1">
                  <dt className="text-muted-2">Email</dt>
                  <dd className="m-0 break-all font-medium text-ink">{DEMO_LOGIN.email}</dd>
                  <dt className="text-muted-2">Password</dt>
                  <dd className="m-0 break-all font-medium text-ink">{DEMO_LOGIN.password}</dd>
                </dl>
                <button
                  type="button"
                  onClick={() => {
                    setMode("password")
                    setEmail(DEMO_LOGIN.email)
                    setPassword(DEMO_LOGIN.password)
                    setError("")
                  }}
                  className="mt-3 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
                >
                  Fill in the demo login
                </button>
              </div>

              <div role="group" aria-label="Sign-in method" className="mb-6 mt-6 flex rounded-lg border border-line p-1">
                <button
                  type="button"
                  aria-pressed={mode === "magic"}
                  onClick={() => {
                    setMode("magic")
                    setError("")
                  }}
                  className={tabCls(mode === "magic")}
                >
                  Email link
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "password"}
                  onClick={() => {
                    setMode("password")
                    setError("")
                  }}
                  className={tabCls(mode === "password")}
                >
                  Password
                </button>
              </div>

              <form
                onSubmit={mode === "magic" ? handleMagicLink : handlePassword}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="email" className="mb-1 block text-sm font-medium text-muted">
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputCls}
                    placeholder="operator@fpo.example.in"
                  />
                </div>

                {mode === "password" && (
                  <div>
                    <label htmlFor="password" className="mb-1 block text-sm font-medium text-muted">
                      Password
                    </label>
                    <input
                      id="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                )}

                {error && (
                  <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-11 w-full rounded-lg bg-primary font-medium text-white transition-colors hover:bg-primary-hover disabled:bg-muted-2/60"
                >
                  {loading
                    ? "Signing in..."
                    : mode === "magic"
                      ? "Send login link"
                      : "Sign in"}
                </button>
              </form>
            </>
          )}

          <p className="mt-6 text-sm text-muted-2">
            An operator account is required. Ask your FPO admin to add your email.
          </p>
        </div>
      </div>
    </div>
  )
}
