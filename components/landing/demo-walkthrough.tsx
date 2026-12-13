"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"

// Animated walkthrough of one tomato request, end to end. Nothing here is a
// live call: the agent lines come from docs/bolna-prompts.md, the amounts and
// the SMS text are the real engine and template output for 15 qtl tomato from
// Srinivaspur (prices of 11 Dec 2026), and the pool is the one in the demo FPO.

type Line = { who: "agent" | "farmer"; kn: string; en: string; options?: boolean }

const CHAT: Line[] = [
  { who: "agent", kn: "ನಮಸ್ಕಾರ, ನಾನು ಮಂಡಿ ಸಾಥಿ. ಯಾವ ಬೆಳೆ ಮಾರಬೇಕು ಅಂತಿದ್ದೀರಾ?", en: "Hello, I am Mandi Saathi. Which crop do you want to sell?" },
  { who: "farmer", kn: "ಟೊಮೇಟೊ", en: "Tomato" },
  { who: "agent", kn: "ಎಷ್ಟು ಕ್ವಿಂಟಾಲ್ ಇದೆ?", en: "How many quintals?" },
  { who: "farmer", kn: "ಹದಿನೈದು ಕ್ವಿಂಟಾಲ್", en: "15 quintals" },
  { who: "agent", kn: "ನಿಮ್ಮ ಊರು ಯಾವುದು? ತಾಲ್ಲೂಕು ಕೂಡ ಹೇಳಿ.", en: "Which village? Tell me the taluk too." },
  { who: "farmer", kn: "ಶ್ರೀನಿವಾಸಪುರ", en: "Srinivaspur" },
  { who: "agent", kn: "ವ್ಯಾಪಾರಿ ಹತ್ರ ಏನಾದ್ರೂ ಸಾಲ ಇದೆಯಾ? ಹೇಳೋಕೆ ಇಷ್ಟ ಇಲ್ಲದಿದ್ರೆ ಪರವಾಗಿಲ್ಲ.", en: "Do you owe a trader anything? Fine if you would rather not say." },
  { who: "farmer", kn: "ಇಲ್ಲ", en: "No" },
  { who: "agent", kn: "ಒಂದು ನಿಮಿಷ, ಹತ್ತಿರದ ಮಂಡಿ ಬೆಲೆ ನೋಡ್ತಿದ್ದೀನಿ.", en: "One minute, checking nearby mandi prices." },
  { who: "agent", kn: "ಯಾವುದನ್ನು ಮಾಡಬೇಕು ಅನ್ನೋ ತೀರ್ಮಾನ ನಿಮ್ದೇ.", en: "Three options, then: the decision is yours.", options: true },
  { who: "agent", kn: "ಹತ್ತಿರದ ರೈತರ ಜೊತೆ ಸೇರಿ ಲಾರಿ ಹಂಚಿಕೊಳ್ಳೋಕೆ ಆಸಕ್ತಿ ಇದೆಯಾ?", en: "Would you share a truck with nearby farmers?" },
  { who: "farmer", kn: "ಹೌದು", en: "Yes" },
]

const OPTIONS = [
  ["ಬಂಗಾರಪೇಟೆಗೆ ಹಂಚಿಕೆ ಲಾರಿ", "₹17,200", "ಸ್ವಲ್ಪ ಖಚಿತ"],
  ["ಬಂಗಾರಪೇಟೆ ಮಂಡಿ, ನೀವೊಬ್ಬರೇ", "₹16,000", "ಹೆಚ್ಚು ಖಚಿತ"],
  ["ಶ್ರೀನಿವಾಸಪುರ ಮಂಡಿಯಲ್ಲಿ", "₹13,200", "ಹೆಚ್ಚು ಖಚಿತ"],
]

// Output of adviceSmsTemplate() for this request.
const SMS = `ಮಂಡಿ ಸಾಥಿ: ಟೊಮೇಟೊ 15 ಕ್ವಿಂಟಾಲ್
1. ಬಂಗಾರಪೇಟೆಗೆ ಹಂಚಿಕೆ ಲಾರಿ ₹17,200 (ಸ್ವಲ್ಪ ಖಚಿತ)
2. ಬಂಗಾರಪೇಟೆ ಮಂಡಿ, ನೀವೊಬ್ಬರೇ ₹16,000 (ಹೆಚ್ಚು ಖಚಿತ)
3. ಶ್ರೀನಿವಾಸಪುರ ಮಂಡಿಯಲ್ಲಿ ₹13,200 (ಹೆಚ್ಚು ಖಚಿತ)
ಹಂಚಿಕೆ ಲಾರಿಗೆ ರೈತ ಸಂಘ ಕರೆ ಮಾಡುತ್ತೆ.
ನಿರ್ಧಾರ ನಿಮ್ಮದು.`

// The tomato pool in the demo FPO (Bangarpet APMC, 47 of 50 quintals).
const MEMBERS = [
  ["Srinivaspur", 15, true],
  ["Diguvachinthapalli", 12, false],
  ["Kondlavari Palle", 20, false],
] as const
const POOL_QTL = 47
const TRUCK_QTL = 50

type Scene = "missed" | "incoming" | "chat" | "sms" | "requests" | "pool" | "confirm" | "notified"
type Step = { chapter: 0 | 1; scene: Scene; ms: number; caption: string; upto?: number }

const STEPS: Step[] = [
  { chapter: 0, scene: "missed", ms: 2800, caption: "The farmer gives a missed call. It costs nothing." },
  { chapter: 0, scene: "incoming", ms: 2600, caption: "Mandi Saathi calls back within seconds." },
  { chapter: 0, scene: "chat", upto: 2, ms: 3200, caption: "The agent asks one question at a time, in Kannada." },
  { chapter: 0, scene: "chat", upto: 4, ms: 2800, caption: "Bags are fine too. The agent asks the bag weight and converts." },
  { chapter: 0, scene: "chat", upto: 6, ms: 2800, caption: "The village sets which mandis and warehouses are in reach." },
  { chapter: 0, scene: "chat", upto: 8, ms: 3200, caption: "Debt is optional. It shows what the trader tie costs." },
  { chapter: 0, scene: "chat", upto: 10, ms: 5200, caption: "Three options, ranked by money in hand after every cost. The numbers come from the engine." },
  { chapter: 0, scene: "chat", upto: 12, ms: 3600, caption: "The agent never picks. The farmer agrees to a shared truck." },
  { chapter: 0, scene: "sms", ms: 5200, caption: "The same numbers arrive by SMS, in Kannada and English, to keep." },
  { chapter: 1, scene: "requests", ms: 3800, caption: "The request reaches the FPO dashboard." },
  { chapter: 1, scene: "pool", ms: 4600, caption: "Nearby tomato lots for the same week form a pool to Bangarpet: 47 of 50 quintals." },
  { chapter: 1, scene: "confirm", ms: 4600, caption: "The operator sets pickup date, place and vehicle, then confirms." },
  { chapter: 1, scene: "notified", ms: 5200, caption: "Every member gets a call and an SMS with the pickup. Their answers show here." },
]

const CHAPTERS = ["The farmer’s call", "The FPO dashboard"]
const firstOf = (c: number) => STEPS.findIndex((s) => s.chapter === c)

export function DemoWalkthrough() {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const started = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const step = STEPS[i]
  const done = i === STEPS.length - 1

  // Start when scrolled into view (not for reduced motion); pause when out of view.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started.current && !reduce) {
        started.current = true
        setPlaying(true)
      } else if (!e.isIntersecting) {
        setPlaying(false)
      }
    }, { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!playing) return
    if (done) {
      const t = setTimeout(() => setPlaying(false), step.ms)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setI((n) => n + 1), step.ms)
    return () => clearTimeout(t)
  }, [i, playing, done, step.ms])

  const toggle = () => {
    started.current = true
    if (playing) return setPlaying(false)
    if (done) setI(0)
    setPlaying(true)
  }
  const jump = (c: number) => {
    started.current = true
    setI(firstOf(c))
    setPlaying(true)
  }

  return (
    <div ref={root} className="grid items-center gap-10 md:grid-cols-[0.9fr_1.1fr]">
      <div className="flex min-w-0 flex-col gap-6">
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {CHAPTERS.map((label, c) => {
            const steps = STEPS.filter((s) => s.chapter === c)
            const pos = i - firstOf(c)
            const frac = step.chapter > c ? 1 : step.chapter < c ? 0 : (pos + (playing ? 1 : 0)) / steps.length
            const active = step.chapter === c
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => jump(c)}
                  aria-current={active ? "step" : undefined}
                  className={`w-full rounded-lg px-4 py-3 text-left transition-colors ${active ? "bg-primary-tint" : "hover:bg-section"}`}
                >
                  <span className={`flex items-baseline gap-3 font-heading text-lg font-semibold ${active ? "text-ink" : "text-muted-2"}`}>
                    <span className="text-sm text-primary">{c + 1}</span>
                    {label}
                  </span>
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{
                        width: `${frac * 100}%`,
                        transition: active && playing ? `width ${step.ms}ms linear` : "none",
                      }}
                    />
                  </span>
                </button>
              </li>
            )
          })}
        </ol>

        <p aria-live="polite" className="m-0 min-h-[3.5rem] text-lg leading-relaxed text-muted">
          {step.caption}
        </p>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="button"
            onClick={toggle}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-input-line px-4 font-medium text-ink transition-colors hover:bg-section"
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
            {playing ? "Pause" : done ? "Replay" : "Play"}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setPlaying(false); setI((n) => Math.max(0, n - 1)) }} disabled={i === 0} className="min-h-11 min-w-11 rounded-lg text-muted hover:bg-section disabled:opacity-40" aria-label="Previous step">←</button>
            <button type="button" onClick={() => { setPlaying(false); setI((n) => Math.min(STEPS.length - 1, n + 1)) }} disabled={done} className="min-h-11 min-w-11 rounded-lg text-muted hover:bg-section disabled:opacity-40" aria-label="Next step">→</button>
          </div>
        </div>
        <p className="m-0 text-sm text-muted-2">
          A walkthrough of one real result. Amounts and SMS text are the engine’s output for this request; the pool is the one in the{" "}
          <a href="/login" className="text-primary">demo dashboard</a>.
        </p>
      </div>

      <div className="flex min-w-0 justify-center md:min-h-[540px] md:items-center md:justify-end" aria-hidden="true">
        {step.chapter === 0 ? <Phone step={step} prevUpto={i > 0 ? STEPS[i - 1].upto ?? 0 : 0} /> : <Browser scene={step.scene} />}
      </div>
    </div>
  )
}

/* ---------- Farmer: phone ---------- */

function Phone({ step, prevUpto }: { step: Step; prevUpto: number }) {
  return (
    <div className="relative h-[540px] w-[280px] shrink-0 rounded-[2.75rem] bg-ink p-3 shadow-[0_24px_50px_-20px_rgba(15,31,23,0.55)]">
      <div className="relative flex h-full flex-col overflow-hidden rounded-[2.1rem] bg-surface">
        <div className="flex justify-between px-6 pb-1 pt-3 text-[11px] font-medium text-muted-2">
          <span>9:41</span>
          <span className="mx-auto h-4 w-16 rounded-full bg-ink" />
          <span>4G</span>
        </div>
        {step.scene === "missed" && <CallScreen key="missed" title="Mandi Saathi" sub="Calling…" ended />}
        {step.scene === "incoming" && <CallScreen key="incoming" title="Mandi Saathi" sub="Incoming call" incoming />}
        {step.scene === "chat" && <Chat upto={step.upto ?? 0} prevUpto={prevUpto} />}
        {step.scene === "sms" && <Sms />}
      </div>
    </div>
  )
}

function CallScreen({ title, sub, ended, incoming }: { title: string; sub: string; ended?: boolean; incoming?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-between bg-ink-2 px-6 pb-10 pt-14 text-on-dark">
      <div className="flex flex-col items-center gap-3">
        <span className={`grid h-20 w-20 place-items-center rounded-full bg-primary text-3xl font-bold ${incoming ? "motion-safe:animate-pulse" : ""}`}>M</span>
        <span className="font-heading text-xl font-semibold">{title}</span>
        <span className="text-sm text-on-dark-muted">{sub}</span>
        {ended && <span className="mt-2 animate-demo-in rounded-full bg-ink-active px-3 py-1 text-xs text-on-dark-muted [animation-delay:1.4s]">Hung up after one ring</span>}
      </div>
      <div className="flex gap-16">
        {incoming && <span className="grid h-14 w-14 place-items-center rounded-full bg-[#DC2626]"><PhoneIcon down /></span>}
        <span className={`grid h-14 w-14 place-items-center rounded-full ${incoming ? "bg-primary" : "bg-[#DC2626]"}`}><PhoneIcon down={!incoming} /></span>
      </div>
    </div>
  )
}

function Chat({ upto, prevUpto }: { upto: number; prevUpto: number }) {
  return (
    <>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-sm font-bold text-white">M</span>
        <span className="text-sm font-semibold">Mandi Saathi</span>
        <span className="ml-auto text-xs tabular-nums text-primary">● on call</span>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-2 overflow-hidden px-3 pb-4">
        {CHAT.slice(0, upto).map((l, n) => {
          const fresh = n >= prevUpto
          const style: CSSProperties | undefined = fresh ? { animationDelay: `${(n - prevUpto) * 900}ms` } : undefined
          return (
            <div key={n} style={style} className={`flex max-w-[88%] flex-col gap-0.5 rounded-2xl px-3 py-2 text-[13px] leading-snug ${fresh ? "animate-demo-in" : ""} ${l.who === "agent" ? "self-start rounded-bl-sm bg-section" : "self-end rounded-br-sm bg-primary text-white"}`}>
              {l.options && <OptionsCard />}
              <span lang="kn" className="font-kn">{l.kn}</span>
              <span className={`text-[11px] ${l.who === "agent" ? "text-muted-2" : "text-primary-tint"}`}>{l.en}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function OptionsCard() {
  return (
    <ol className="m-0 mb-1 flex list-none flex-col gap-1 p-0">
      {OPTIONS.map(([label, amount, conf], n) => (
        <li key={label} className="rounded-lg bg-surface px-2 py-1.5">
          <span className="flex justify-between gap-2 font-kn" lang="kn">
            <span>{n + 1}. {label}</span>
            <span className="font-semibold text-primary">{amount}</span>
          </span>
          <span lang="kn" className="block font-kn text-[11px] text-muted-2">{conf}</span>
        </li>
      ))}
    </ol>
  )
}

function Sms() {
  return (
    <>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="text-sm font-semibold">Messages</span>
        <span className="ml-auto text-xs text-muted-2">now</span>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-2 px-3 pb-4">
        <div className="max-w-[92%] animate-demo-in whitespace-pre-line rounded-2xl rounded-bl-sm bg-section px-3 py-2 font-kn text-[13px] leading-relaxed" lang="kn">
          {SMS}
        </div>
        <div className="max-w-[92%] animate-demo-in rounded-2xl rounded-bl-sm bg-section px-3 py-2 text-[12px] leading-relaxed text-muted [animation-delay:1.2s]">
          Mandi Saathi: Tomato, 15 quintal. 1. Shared truck to Bangarpet mandi: Rs 17,200 (medium confidence)… The decision is yours.
        </div>
      </div>
    </>
  )
}

/* ---------- FPO: dashboard ---------- */

function Browser({ scene }: { scene: Scene }) {
  const path = scene === "requests" ? "requests" : "pools/tomato-bangarpet"
  return (
    <div className="w-full max-w-[560px] overflow-hidden rounded-xl border border-line bg-surface shadow-[0_24px_50px_-20px_rgba(15,31,23,0.35)]">
      <div className="flex items-center gap-2 border-b border-line bg-section px-3 py-2">
        <span className="flex gap-1.5"><Dot /><Dot /><Dot /></span>
        <span className="ml-2 flex-1 truncate rounded-md bg-surface px-3 py-1 text-xs text-muted-2">mandi-saathi-livid.vercel.app/{path}</span>
      </div>
      <div className="flex min-h-[400px]">
        <nav className="hidden w-32 shrink-0 flex-col gap-1 bg-ink p-3 text-xs text-on-dark-muted sm:flex">
          <span className="mb-2 font-heading text-sm font-bold text-on-dark">Mandi Saathi</span>
          {["Overview", "Requests", "Pools", "Prices", "Map"].map((t) => (
            <span key={t} className={`rounded px-2 py-1.5 ${(t === "Requests" && scene === "requests") || (t === "Pools" && scene !== "requests") ? "bg-ink-active text-on-dark" : ""}`}>{t}</span>
          ))}
        </nav>
        <div className="min-w-0 flex-1 p-4 text-sm">
          {scene === "requests" && <Requests />}
          {scene === "pool" && <Pool />}
          {scene === "confirm" && <Confirm />}
          {scene === "notified" && <Notified />}
        </div>
      </div>
    </div>
  )
}

function Requests() {
  return (
    <>
      <Title>Requests</Title>
      <table className="w-full border-collapse text-left text-xs">
        <thead className="text-muted-2">
          <tr><th className="py-2 font-medium">Crop</th><th className="font-medium">Qty</th><th className="font-medium">Village</th><th className="font-medium">Pool</th></tr>
        </thead>
        <tbody>
          {MEMBERS.map(([village, qtl, isNew]) => (
            <tr key={village} style={isNew ? { animationDelay: "500ms" } : undefined} className={`border-t border-line ${isNew ? "animate-demo-in bg-accent-tint" : ""}`}>
              <td className="py-2.5">Tomato{isNew && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">New</span>}</td>
              <td className="tabular-nums">{qtl} qtl</td>
              <td className="truncate">{village}</td>
              <td>Yes</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function PoolHeader({ status, tone }: { status: string; tone: "accent" | "primary" }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <Title>Tomato → Bangarpet APMC</Title>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone === "accent" ? "bg-accent-tint text-accent-ink" : "bg-primary-tint text-primary"}`}>{status}</span>
    </div>
  )
}

function Pool() {
  return (
    <>
      <PoolHeader status="Proposed" tone="accent" />
      <div className="mt-1 flex justify-between text-xs text-muted-2">
        <span>Truck fill</span>
        <span className="tabular-nums">{POOL_QTL} / {TRUCK_QTL} qtl</span>
      </div>
      <div className="relative mt-1 h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full origin-left animate-demo-in rounded-full bg-primary [animation-duration:1.4s]" style={{ width: `${(POOL_QTL / TRUCK_QTL) * 100}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: "60%" }} />
      </div>
      <p className="m-0 mt-1 text-[11px] text-muted-2">Proposed at 60% full · within 15 km · same sale week</p>
      <ul className="m-0 mt-4 list-none p-0 text-xs">
        {MEMBERS.map(([village, qtl], n) => (
          <li key={village} style={{ animationDelay: `${600 + n * 350}ms` }} className="flex animate-demo-in justify-between border-t border-line py-2">
            <span>{village}</span><span className="tabular-nums">{qtl} qtl</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Confirm() {
  const fields = [["Pickup", "Tue, 22 Dec · 6:00 am"], ["Place", "Srinivaspur bus stand"], ["Vehicle", "One 5-tonne truck"]]
  return (
    <>
      <PoolHeader status="Proposed" tone="accent" />
      <div className="mt-3 flex flex-col gap-3">
        {fields.map(([label, value], n) => (
          <label key={label} className="block text-xs text-muted-2">
            {label}
            <span className="mt-1 block overflow-hidden rounded-md border border-input-line px-3 py-2 text-sm text-ink">
              <span className="block animate-demo-in whitespace-nowrap" style={{ animationDelay: `${300 + n * 400}ms` }}>{value}</span>
            </span>
          </label>
        ))}
      </div>
      <span className="mt-4 inline-flex min-h-10 animate-demo-press items-center rounded-lg bg-primary px-5 text-sm font-semibold text-white">Confirm Pool</span>
    </>
  )
}

function Notified() {
  return (
    <>
      <PoolHeader status="Confirmed" tone="primary" />
      <p className="m-0 text-xs text-muted-2">Pickup Tue, 22 Dec · Srinivaspur bus stand</p>
      <ul className="m-0 mt-4 list-none p-0 text-xs">
        {MEMBERS.map(([village, qtl], n) => (
          <li key={village} className="grid grid-cols-[1fr_auto] gap-1 border-t border-line py-2.5">
            <span className="font-medium">{village} · {qtl} qtl</span>
            <span style={{ animationDelay: `${1400 + n * 500}ms` }} className="animate-demo-in rounded-full bg-primary-tint px-2 font-semibold text-primary">Yes</span>
            <span style={{ animationDelay: `${300 + n * 300}ms` }} className="animate-demo-in text-muted-2">Call placed · SMS sent</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/* ---------- bits ---------- */

function Title({ children }: { children: ReactNode }) {
  return <p className="m-0 mb-2 font-heading text-base font-semibold">{children}</p>
}

function Dot() {
  return <span className="h-2.5 w-2.5 rounded-full bg-input-line" />
}

function PhoneIcon({ down }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-6 w-6 fill-white ${down ? "rotate-[135deg]" : ""}`}>
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
    </svg>
  )
}

function PlayIcon() {
  return <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current"><path d="M4 2.5v11l9-5.5z" /></svg>
}

function PauseIcon() {
  return <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" /></svg>
}
