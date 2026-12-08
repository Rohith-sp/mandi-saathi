import Link from "next/link"

const WRAP = "mx-auto max-w-6xl px-6"
const SECTION_Y = "py-16 md:py-20"

const steps = [
  ["01", "Call and speak Kannada", "Crop, quantity, village, one question at a time. Bags are converted after asking the bag weight."],
  ["02", "Hear up to three options", "Ranked by money in hand after every cost, each with a confidence level. Stale prices are called out."],
  ["03", "Join a pool if it helps", "When nearby farmers sell the same crop that week, a shared truck or pooled deposit becomes reachable."],
  ["04", "Get it by SMS", "The same numbers arrive as a Kannada SMS to keep and show at home."],
]

const options = [
  ["Shared truck to far mandi", "Confidence: medium", "₹ net"],
  ["Sell locally", "Confidence: high", "₹ net"],
  ["Store + warehouse loan", "Range P10–P90 · low", "₹ range"],
]

const pains = [
  ["Transport does not scale down", "A truck costs about the same for 10 quintals as for 50, so a small lot loses most of the price gain.",
    <><rect x="1" y="7" width="15" height="10" rx="1" /><path d="M16 10h4l3 3v4h-7z" /><circle cx="6" cy="18" r="2" /><circle cx="19" cy="18" r="2" /></>],
  ["Storage credit has a floor", "Pledge loans against e-NWR receipts exist, but the minimum loan is ₹1 lakh. One small lot rarely reaches it.",
    <><path d="M3 21h18" /><path d="M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /></>],
  ["Debt ties the farmer to the trader", "Input credit decides where they sell. The call shows what each option leaves after the debt.",
    <><path d="M12 1v22" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>],
] as const

const stats = [
  ["15 km", "Same crop, same week, within this radius", "text-primary"],
  ["50 qtl", "One truck’s capacity, shared by members", "text-primary"],
  ["60%", "Fill at which a truck pool is proposed", "text-primary"],
  ["75%", "Loan-to-value on e-NWR warehouse receipts", "text-accent"],
]

const crops = [
  ["Ragi", "ರಾಗಿ", "storable"],
  ["Tur", "ತೊಗರಿ", "storable"],
  ["Tomato", "ಟೊಮೆಟೊ", "perishable"],
]

const never = [
  "Never calculates amounts itself; every number comes from the engine",
  "Never tells the farmer which option to pick",
  "Every option carries a confidence level",
  "Prices older than 2 days are called out",
]

const fpoCards = [
  ["Requests", "Filter by crop, week, status"],
  ["Pools", "Members, quantity, gain per farmer"],
  ["Prices", "Latest mandi rates, staleness"],
  ["Map", "Requests near your FPO"],
]

const navLink = "inline-flex min-h-11 items-center text-muted no-underline transition-colors hover:text-primary-hover"
const btn = "inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-base font-semibold no-underline transition-colors"
const h2 = "m-0 font-heading text-3xl font-bold tracking-tight sm:text-4xl"
const lead = "m-0 text-lg leading-relaxed"
const card = "rounded-card border border-line p-5"

export function Landing() {
  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3`}>
          <Link href="/" className="flex items-center gap-2.5 text-ink no-underline">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-white" aria-hidden="true"><path d="M12 22V12" /><path d="M12 12C12 7 8 4 4 4c0 5 3 8 8 8z" /><path d="M12 12c0-4 3-7 8-7 0 4-3 7-8 7z" /></svg>
            </span>
            <span className="font-heading text-xl font-bold">Mandi Saathi</span>
            <span lang="kn" className="hidden font-kn text-sm text-muted-2 sm:inline">ಮಂಡಿ ಸಾಥಿ</span>
          </Link>
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm sm:text-base">
            <a href="#how" className={`${navLink} hidden sm:inline-flex`}>How it works</a>
            <a href="#pooling" className={`${navLink} hidden sm:inline-flex`}>Pooling</a>
            <a href="#fpo" className={`${navLink} hidden sm:inline-flex`}>For FPOs</a>
            <a href="/login" className="inline-flex min-h-11 items-center rounded-lg bg-ink px-4 font-medium text-white no-underline transition-colors hover:bg-ink-2">Operator login</a>
          </nav>
        </div>
      </header>

      <main>
        <section className={`${WRAP} flex flex-wrap items-center gap-12 pb-16 pt-12 md:pt-20`}>
          <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
            <span className="self-start rounded-full bg-primary-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-primary">Kannada voice advice for small farmers</span>
            <h1 className="m-0 font-heading text-4xl font-bold leading-tight tracking-tight text-balance sm:text-6xl sm:leading-[1.05]">Know what each sale leaves in your hand.</h1>
            <p className={`${lead} max-w-xl text-muted`}>A farmer calls from any phone and speaks in Kannada. Mandi Saathi compares selling locally, at a farther mandi, in a shared truck, or storing with a warehouse loan, after commission, transport, spoilage and interest. The decision stays with the farmer.</p>
            <div className="flex flex-wrap gap-3">
              <a href="#how" className={`${btn} bg-primary text-white hover:bg-primary-hover hover:text-white`}>See how a call works</a>
              <a href="/requests" className={`${btn} border border-input-line text-ink hover:bg-section hover:text-ink`}>Open FPO dashboard</a>
            </div>
          </div>
          <div className="flex min-w-0 flex-[1_1_340px] justify-center">
            <figure aria-label="Example of what a farmer hears on a call" className="m-0 flex w-full max-w-md flex-col gap-4 rounded-3xl bg-ink p-6 text-on-dark shadow-xl shadow-ink/20">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-on-dark-faint">Advice call · 15 qtl ragi</span>
                <span className="rounded-full bg-ink-active px-2.5 py-1 text-xs text-on-dark-muted">Example</span>
              </div>
              <p lang="kn" className="m-0 font-kn text-lg leading-relaxed">ನಿಮ್ಮ ಕೈಗೆ ಬರುವ ಹಣ, ಮೂರು ಆಯ್ಕೆಗಳು:</p>
              <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
                {options.map(([t, c, v], i) => (
                  <li key={t} className="flex items-center justify-between gap-3 rounded-card bg-ink-2 px-4 py-3.5">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="font-heading text-sm font-semibold text-on-dark-faint">{i + 1}</span>
                      <div className="flex min-w-0 flex-col gap-1"><span className="font-semibold">{t}</span><span className="text-sm text-on-dark-faint">{c}</span></div>
                    </div>
                    <span className="shrink-0 rounded-md border border-dashed border-line-dark px-2 py-1 font-heading text-sm text-on-dark-muted">{v}</span>
                  </li>
                ))}
              </ol>
              <figcaption className="text-sm text-on-dark-faint">“The decision is yours.” Same numbers arrive by SMS.</figcaption>
            </figure>
          </div>
        </section>

        <section id="how" className="scroll-mt-16 border-y border-line bg-section">
          <div className={`${WRAP} ${SECTION_Y} flex flex-col gap-10`}>
            <div className="flex max-w-2xl flex-col gap-3">
              <h2 className={h2}>One phone call. No app, no typing.</h2>
              <p className={`${lead} text-muted-2`}>The voice agent only listens and speaks. Every amount comes from our calculation engine, never from the language model.</p>
            </div>
            <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5 p-0">
              {steps.map(([n, t, d]) => (
                <li key={n} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-6">
                  <span className="font-heading text-sm font-semibold text-primary">{n}</span>
                  <h3 className="m-0 text-xl">{t}</h3>
                  <p className="m-0 leading-relaxed text-muted-2">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="pooling" className={`${WRAP} ${SECTION_Y} flex scroll-mt-16 flex-wrap items-start gap-12`}>
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
            <h2 className={h2}>Why price apps aren’t enough</h2>
            <p className={`${lead} text-muted-2`}>Small farmers with 10–20 quintals usually sell to the local trader at that day’s quote. They can see better prices elsewhere and still can’t reach them.</p>
            <div className="mt-2 grid grid-cols-1 gap-4 min-[400px]:grid-cols-2">
              <div className="flex flex-col gap-1.5 rounded-card bg-accent-tint p-5"><span className="font-heading text-3xl font-bold text-accent-ink">₹5k–20k</span><span className="text-sm leading-normal text-accent-ink">lost per selling cycle</span></div>
              <div className="flex flex-col gap-1.5 rounded-card bg-primary-tint p-5"><span className="font-heading text-3xl font-bold text-primary">20–30%</span><span className="text-sm leading-normal text-primary-hover">post-harvest loss from storage and timing</span></div>
            </div>
            <span className="text-sm text-muted-2">Source: Tech4Bharat GAVS 2026 problem statement 6.1</span>
          </div>
          <ul className="m-0 flex min-w-0 flex-[1_1_480px] list-none flex-col gap-4 p-0">
            {pains.map(([t, d, icon]) => (
              <li key={t} className={`flex gap-4 ${card}`}>
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-accent-tint">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-accent" aria-hidden="true">{icon}</svg>
                </span>
                <div className="flex flex-col gap-1.5"><strong>{t}</strong><span className="leading-relaxed text-muted-2">{d}</span></div>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${WRAP} flex flex-col gap-6 pb-16 md:pb-20`}>
          <h2 className={h2}>How pooling works</h2>
          <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
            {stats.map(([v, d, c]) => (
              <div key={v} className={`flex flex-col-reverse gap-1.5 ${card}`}>
                <dt className="leading-normal text-muted-2">{d}</dt>
                <dd className={`m-0 font-heading text-3xl font-bold tabular-nums ${c}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap items-stretch gap-6">
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-2xl bg-section p-6">
              <h3 className="m-0 text-lg">Crops in the pilot</h3>
              <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
                {crops.map(([en, kn, k]) => (
                  <li key={en} className="rounded-full border border-line bg-surface px-3.5 py-2 text-sm">{en} <span lang="kn" className="font-kn text-muted-2">{kn}</span> · {k}</li>
                ))}
              </ul>
              <span className="text-sm text-muted-2">Prices: data.gov.in daily mandi feed, AGMARKNET history.</span>
            </div>
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-3 rounded-2xl bg-section p-6">
              <h3 className="m-0 text-lg">Guardrails on every call</h3>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {never.map((n) => (
                  <li key={n} className="flex gap-2.5 text-muted">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 flex-none text-primary" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="fpo" className="scroll-mt-16 bg-ink text-on-dark">
          <div className={`${WRAP} ${SECTION_Y} flex flex-wrap items-center gap-10`}>
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
              <h2 className={h2}>For FPO operators</h2>
              <p className={`${lead} text-on-dark-muted`}>See your farmers’ sale requests, review proposed pools within 15 km, set pickup details and confirm. Members get a call and an SMS.</p>
              <a href="/requests" className={`${btn} self-start bg-surface text-ink hover:bg-primary-tint hover:text-ink`}>Open dashboard</a>
            </div>
            <ul className="m-0 grid min-w-0 flex-[1_1_420px] list-none grid-cols-1 gap-4 p-0 min-[400px]:grid-cols-2">
              {fpoCards.map(([t, d]) => (
                <li key={t} className="flex flex-col gap-1.5 rounded-card border border-line-dark p-5"><strong>{t}</strong><span className="text-sm text-on-dark-muted">{d}</span></li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className={`${WRAP} flex flex-wrap justify-between gap-3 py-8 text-sm text-muted-2`}>
        <span>Mandi Saathi · Team Quantum Pickles · Tech4Bharat (GAVS 2026), Problem 6.1</span>
        <span>Built on Bolna · Sarvam · Next.js · Supabase · Twilio</span>
        <span>Distress? Tele-MANAS 14416</span>
      </footer>
    </div>
  )
}
