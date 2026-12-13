"use client"

import { useEffect, useState } from "react"
import { createBrowserClient } from "@/lib/supabase/browser"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { DEMO_LOGIN } from "@/lib/demo-login"
import { Logo } from "@/components/brand/logo"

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

    router.push("/overview")
    router.refresh()
  }

  const inputCls =
    "min-h-11 w-full rounded-xl border border-input-line bg-white px-3 text-ink outline-none focus-visible:border-deep focus-visible:ring-2 focus-visible:ring-deep"
  const tabCls = (active: boolean) =>
    `min-h-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors ${
      active ? "bg-deep text-white" : "text-muted hover:bg-white"
    }`

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-3 sm:p-6">
      <div className="grid w-full max-w-5xl gap-3 lg:grid-cols-[minmax(0,28rem)_1fr]">
        <div className="rounded-shell bg-white p-6 sm:p-8">
          <Link href="/" aria-label="Mandi Saathi home" className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep">
            <Logo />
          </Link>
          <Link href="/" className="mt-4 flex min-h-11 w-fit items-center text-sm font-medium text-muted hover:text-ink">
            ← Back to home
          </Link>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Operator sign in</h1>
          <p className="mt-1 text-sm text-muted-2">FPO Operator Dashboard</p>

          {sent ? (
            <div className="mt-6 space-y-4">
              <div role="status" className="rounded-bento bg-lime-soft p-4 text-sm text-ink">
                Login link sent to <span className="font-medium">{email}</span>.
                Open it in this browser to continue.
              </div>
              <button
                type="button"
                onClick={() => {
                  setSent(false)
                  setPassword("")
                }}
                className="min-h-11 w-full rounded-full border border-input-line font-medium text-ink hover:bg-soft"
              >
                Back to login
              </button>
            </div>
          ) : (
            <>
              <div className="mt-6 rounded-bento bg-lime p-5 text-sm text-ink">
                <p className="m-0 font-semibold">Try the demo dashboard</p>
                <p className="m-0 mt-1">Sample data, read-only. FPO operators use their own login below.</p>
                <dl className="m-0 mt-3 grid grid-cols-[5.5rem_1fr] gap-y-1">
                  <dt>Email</dt>
                  <dd className="m-0 break-all font-medium">{DEMO_LOGIN.email}</dd>
                  <dt>Password</dt>
                  <dd className="m-0 break-all font-medium">{DEMO_LOGIN.password}</dd>
                </dl>
                <button
                  type="button"
                  onClick={() => {
                    setMode("password")
                    setEmail(DEMO_LOGIN.email)
                    setPassword(DEMO_LOGIN.password)
                    setError("")
                  }}
                  className="mt-3 inline-flex min-h-11 items-center rounded-full bg-deep px-5 font-medium text-white transition-colors hover:bg-ink"
                >
                  Fill in the demo login
                </button>
              </div>

              <div role="group" aria-label="Sign-in method" className="mb-6 mt-6 flex rounded-full bg-soft p-1">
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
                  <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-11 w-full rounded-full bg-deep font-medium text-white transition-colors hover:bg-ink disabled:bg-muted-2/60"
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

        <div className="hidden overflow-hidden rounded-bento bg-deep lg:relative lg:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/tomato-farm.jpg" alt="" className="absolute inset-0 h-full w-full rounded-bento object-cover" />
        </div>
      </div>
    </div>
  )
}
