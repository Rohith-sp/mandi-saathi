import Link from "next/link"
import { IBM_Plex_Mono } from "next/font/google"
import { DemoWalkthrough } from "./demo-walkthrough"

// Direction: the page reads like a mandi sale slip (patti). The hero is the slip
// itself: every deduction a farmer pays, ending in "in your hand". No amounts
// are shown because the landing page has no real call behind it.
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" })

const WRAP = "mx-auto max-w-6xl px-6"
const MONO = "font-[family-name:var(--font-mono)]"

// A real /api/advise result (engine output, not illustrative): 15 qtl tomato,
// Srinivaspur, prices of 11 Dec 2026, computed 12 Dec 2026.
const example = [
  ["Shared truck to Bangarpet APMC", "₹17,200", "Medium"],
  ["Own trip to Bangarpet APMC", "₹16,000", "High"],
  ["Sell at Srinivasapur APMC", "₹13,200", "High"],
]

const evidence = [
  ["23×", "Kolar tomato's highest daily price against its lowest in 2023: ₹400 to ₹9,330 a quintal.", "AGMARKNET"],
  ["33%", "of what the consumer pays for tomato reaches the farmer.", "RBI Working Paper 08/2024"],
  ["11.6%", "of tomato is lost after harvest, the second-highest of any crop in India.", "NABCONS 2022 for MoFPI"],
]

const call = [
  ["Asks", "Crop, quantity and village, one question at a time, in Kannada. Bags are converted after asking the bag weight."],
  ["Compares", "Selling locally, at a farther mandi, in a shared truck, or storing with a warehouse loan where a listed warehouse is near, each after every cost above."],
  ["Reads out", "Up to three options, ranked by money in hand, each with a confidence level. Prices older than 2 days are called out."],
  ["Sends", "The same numbers by SMS, one in Kannada and one in English, to keep and show at home."],
]

const reasons = [
  ["Transport does not scale down", "A truck costs about the same for 10 quintals as for 50, so a small lot loses most of the price gain."],
  ["Storage credit has a floor", "Pledge loans against e-NWR receipts start at ₹1 lakh. One small lot rarely reaches it."],
  ["Debt ties the farmer to the trader", "Input credit decides where they sell. The call shows what each option leaves after the debt."],
]

const rules = [
  "Never calculates amounts in the language model; every number comes from the engine.",
  "Never tells the farmer which option to pick.",
  "Every option carries a confidence level. Future prices are ranges, P10 to P90.",
  "Prices older than 2 days are called out.",
]

const fpo = [
  ["Requests", "Filter by crop, week and status."],
  ["Pools", "Members, quantity, target mandi and each member’s answer."],
  ["Prices", "Latest mandi rates and how old they are."],
  ["Map", "Open requests around your FPO."],
]

// Farmers inside the 15 km radius, positioned for the illustration only.
const farms = [[120, 70], [210, 52], [262, 118], [96, 150], [178, 176], [250, 190], [140, 108]]

const btn = "inline-flex min-h-12 items-center justify-center rounded-lg px-6 font-semibold no-underline transition-[background-color,transform] duration-150 active:scale-[0.97]"

export function Landing() {
  return (
    <div className={`${mono.variable} min-h-screen bg-surface text-ink`}>
      <header className="border-b border-line">
        <div className={`${WRAP} flex items-center justify-between gap-4 py-3`}>
          <Link href="/" className="flex items-baseline gap-2 text-ink no-underline">
            <span className="font-heading text-xl font-bold">Mandi Saathi</span>
            <span lang="kn" className="hidden font-kn text-sm text-muted-2 sm:inline">ಮಂಡಿ ಸಾಥಿ</span>
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-6 text-sm">
            <a href="#demo" className="hidden min-h-11 items-center text-muted no-underline hover:text-ink sm:inline-flex">Demo</a>
            <a href="#call" className="hidden min-h-11 items-center text-muted no-underline hover:text-ink sm:inline-flex">The call</a>
            <a href="#pooling" className="hidden min-h-11 items-center text-muted no-underline hover:text-ink sm:inline-flex">Pooling</a>
            <a href="/login" className="inline-flex min-h-11 items-center font-medium text-primary no-underline hover:text-primary-hover">Operator login →</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-primary-tint">
          <div className={`${WRAP} grid items-center gap-12 py-14 md:grid-cols-[1.1fr_0.9fr] md:py-24`}>
            <div className="flex flex-col gap-6">
              <h1 className="m-0 max-w-xl font-heading text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-6xl">
                The mandi price is not what reaches your hand.
              </h1>
              <p className="m-0 max-w-lg text-lg leading-relaxed text-muted text-pretty">
                A small farmer calls from any phone and speaks Kannada. Mandi Saathi works out every deduction for each way to sell, and reads back what is left. The farmer decides.
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <a href="#demo" className={`${btn} bg-primary text-white hover:bg-primary-hover hover:text-white`}>Watch how it works</a>
                <a href="/login" className="inline-flex min-h-11 items-center font-medium text-ink underline decoration-input-line underline-offset-4 hover:decoration-ink">Try the demo dashboard</a>
              </div>
            </div>

            <figure className="m-0 justify-self-center md:justify-self-end">
              <div className={`${MONO} w-full max-w-sm rotate-[-1.5deg] bg-surface px-6 pb-6 pt-7 text-sm shadow-[0_1px_0_#E5E7EB,0_18px_40px_-12px_rgba(15,31,23,0.25)] [mask-image:radial-gradient(circle_at_6px_0,transparent_5px,#000_5.5px)] [mask-position:-6px_0] [mask-size:16px_100%]`}>
                <div className="flex justify-between border-b border-dashed border-input-line pb-3 text-xs uppercase tracking-wider text-muted-2">
                  <span>Tomato · 15 qtl</span><span>Srinivaspur</span>
                </div>
                <ul className="m-0 list-none p-0">
                  {example.map(([label, amount, confidence]) => (
                    <li key={label} className="flex justify-between gap-4 border-b border-line py-2.5">
                      <span>
                        {label}
                        <span className="block text-xs text-muted-2">Confidence: {confidence}</span>
                      </span>
                      <span className="whitespace-nowrap font-medium text-primary">{amount}</span>
                    </li>
                  ))}
                </ul>
                <p className="m-0 mt-3 text-xs leading-relaxed text-muted-2">
                  In hand, after commission, transport and loss on the way. Prices of 11 Dec 2026.
                </p>
              </div>
              <figcaption className="mt-5 max-w-sm text-sm leading-relaxed text-muted-2">
                A real result from the engine. The call reads these three options in Kannada, then sends them by SMS.
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="demo" aria-labelledby="demo-title" className={`${WRAP} scroll-mt-4 py-16 md:py-24`}>
          <h2 id="demo-title" className="m-0 max-w-2xl font-heading text-3xl font-bold tracking-tight text-balance sm:text-4xl">See one request, from the call to the truck.</h2>
          <div className="mt-10">
            <DemoWalkthrough />
          </div>
        </section>

        <section id="call" className={`${WRAP} scroll-mt-4 py-16 md:py-24`}>
          <h2 className="m-0 max-w-2xl font-heading text-3xl font-bold tracking-tight text-balance sm:text-4xl">One phone call. No app, no typing.</h2>
          <ol className="m-0 mt-10 list-none p-0">
            {call.map(([verb, text]) => (
              <li key={verb} className="grid gap-1 border-t border-line py-5 sm:grid-cols-[10rem_1fr] sm:gap-8">
                <span className="font-heading text-xl font-semibold text-primary">{verb}</span>
                <p className="m-0 max-w-2xl leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-line bg-section">
          <div className={`${WRAP} py-16 md:py-24`}>
            <p className="m-0 max-w-3xl font-heading text-2xl font-medium leading-snug tracking-tight text-balance sm:text-3xl">
              Farmers with 10–20 quintals can see better prices elsewhere and still sell to the local trader. They lose{" "}
              <span className="font-bold text-accent-ink">₹5,000–20,000</span> a selling cycle.
            </p>
            <p className="m-0 mt-3 text-sm text-muted-2">Source: Tech4Bharat GAVS 2026, problem statement 6.1</p>
            <dl className="m-0 mt-10 grid gap-8 md:grid-cols-3">
              {evidence.map(([figure, text, source]) => (
                <div key={figure}>
                  <dt className="font-heading text-4xl font-bold text-accent-ink">{figure}</dt>
                  <dd className="m-0 mt-2 leading-relaxed text-muted">{text}</dd>
                  <dd className="m-0 mt-1 text-xs text-muted-2">Source: {source}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 grid gap-8 md:grid-cols-3">
              {reasons.map(([t, d]) => (
                <div key={t} className="border-t-2 border-accent pt-4">
                  <h3 className="m-0 text-lg">{t}</h3>
                  <p className="m-0 mt-2 leading-relaxed text-muted-2">{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pooling" className={`${WRAP} grid scroll-mt-4 items-center gap-12 py-16 md:grid-cols-2 md:py-24`}>
          <div className="flex flex-col gap-5">
            <h2 className="m-0 font-heading text-3xl font-bold tracking-tight text-balance sm:text-4xl">Pooling makes the far mandi reachable.</h2>
            <p className="m-0 text-lg leading-relaxed text-muted">
              When farmers within <strong className="text-ink">15 km</strong> sell the same crop in the same week, their lots can share one truck of <strong className="text-ink">50 quintals</strong>. A pool is proposed once it is <strong className="text-ink">60% full</strong>. Pooled lots can also reach a warehouse loan at <strong className="text-ink">75%</strong> of the receipt value.
            </p>
            <p className="m-0 text-sm text-muted-2">
              Pilot crops: Ragi <span lang="kn" className="font-kn">ರಾಗಿ</span>, Tur <span lang="kn" className="font-kn">ತೊಗರಿ</span>, Tomato <span lang="kn" className="font-kn">ಟೊಮೆಟೊ</span>. Prices from the data.gov.in daily mandi feed and AGMARKNET history.
            </p>
          </div>
          <figure className="m-0">
            <svg viewBox="0 0 360 250" className="h-auto w-full" role="img" aria-label="Farmers inside a 15 km circle send their lots to one shared truck">
              <circle cx="180" cy="125" r="112" className="fill-primary-tint stroke-primary" strokeDasharray="4 6" />
              <text x="180" y="28" textAnchor="middle" fontSize="12" className="fill-primary">15 km</text>
              {farms.map(([x, y]) => (
                <g key={`${x}-${y}`}>
                  <line x1={x} y1={y} x2="180" y2="125" className="stroke-primary" strokeOpacity="0.35" />
                  <circle cx={x} cy={y} r="7" className="fill-surface stroke-primary" strokeWidth="2" />
                </g>
              ))}
              <g transform="translate(160 112)">
                <rect width="40" height="26" rx="4" className="fill-ink" />
                <rect x="4" y="18" width="32" height="4" className="fill-accent" />
              </g>
            </svg>
            <figcaption className="mt-2 text-center text-sm text-muted-2">Illustration: nearby lots, one truck.</figcaption>
          </figure>
        </section>

        <section className="bg-ink text-on-dark">
          <div className={`${WRAP} grid gap-14 py-16 md:grid-cols-2 md:py-24`}>
            <div>
              <h2 className="m-0 font-heading text-3xl font-bold tracking-tight">What the agent will not do</h2>
              <ul className="m-0 mt-8 list-none p-0">
                {rules.map((r) => (
                  <li key={r} className="border-t border-line-dark py-4 leading-relaxed text-on-dark-muted">{r}</li>
                ))}
              </ul>
            </div>
            <div id="fpo">
              <h2 className="m-0 font-heading text-3xl font-bold tracking-tight">For FPO operators</h2>
              <p className="m-0 mt-4 leading-relaxed text-on-dark-muted">Review your farmers’ requests and the pools proposed around you, set pickup details, and confirm. Members get a call and an SMS.</p>
              <dl className="m-0 mt-6">
                {fpo.map(([t, d]) => (
                  <div key={t} className="flex gap-4 border-t border-line-dark py-3">
                    <dt className="w-24 shrink-0 font-semibold text-on-dark">{t}</dt>
                    <dd className="m-0 text-on-dark-muted">{d}</dd>
                  </div>
                ))}
              </dl>
              <a href="/requests" className={`${btn} mt-8 bg-surface text-ink hover:bg-primary-tint hover:text-ink`}>Open dashboard</a>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${WRAP} flex flex-wrap justify-between gap-3 py-8 text-sm text-muted-2`}>
        <span>Mandi Saathi · Team Quantum Pickles · Tech4Bharat GAVS 2026, problem 6.1</span>
        <span>Bolna · Sarvam · Next.js · Supabase · Android SMS gateway</span>
        <span>Distress? Tele-MANAS 14416</span>
      </footer>
    </div>
  )
}
