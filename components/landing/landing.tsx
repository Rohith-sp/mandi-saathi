import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { DemoWalkthrough } from "./demo-walkthrough"

// Bento layout (13 Dec redesign): one white shell on a grey-green canvas,
// rounded cards in deep green, lime and soft blue, photo cards with
// cut-out labels. Every amount is real engine output or a sourced figure.

// A real /api/advise result (engine output, not illustrative): 15 qtl tomato,
// Srinivaspur, prices of 11 Dec 2026, computed 12 Dec 2026.
const example = [
  ["Shared truck to Bangarpet", "₹17,200", "Medium"],
  ["Own trip to Bangarpet", "₹16,000", "High"],
  ["Sell at Srinivasapur", "₹13,200", "High"],
]

const evidence = [
  ["23×", "Kolar tomato’s highest daily price against its lowest in 2023: ₹400 to ₹9,330 a quintal.", "AGMARKNET", "bg-deep text-white", "text-lime", "text-on-dark-muted"],
  ["33%", "of what the consumer pays for tomato reaches the farmer.", "RBI Working Paper 08/2024", "bg-soft", "text-ink", "text-muted-2"],
  ["11.6%", "of tomato is lost after harvest, the second-highest of any crop in India.", "NABCONS 2022 for MoFPI", "bg-sky", "text-ink", "text-muted"],
] as const

const call = [
  ["Asks", "Crop, quantity and village, one question at a time, in Kannada. Bags are converted after asking the bag weight."],
  ["Compares", "Selling locally, at a farther mandi, in a shared truck, or storing with a warehouse loan, each after every cost."],
  ["Reads out", "Up to three options, ranked by money in hand, each with a confidence level. It never picks one."],
  ["Sends", "The same numbers by SMS, in Kannada and English, to keep and show at home."],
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

const credits = [
  ["Tomatoes, Koyambedu Market", "McKay Savage", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:India_-_Koyambedu_Market_-_Tomatoes_02_(3987058522).jpg"],
  ["Finger millet", "Sengai Podhuvan", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Food_grain_finger_millet.jpg"],
  ["Truck at Azadpur market", "Prateek Rungta", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Eicher_Truck_at_Azadpur_Vegetable_Market.jpg"],
  ["Farmers in a field", "Ksd5", "CC0", "https://commons.wikimedia.org/wiki/File:Indian_farmers.jpg"],
  ["Tomato farm, Chamarajanagar", "T. R. Shankar Raman", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Tomato_farm_Chamarajanagar_District_IMG20170828084351.jpg"],
]

const pill = "inline-flex min-h-10 items-center rounded-full px-4 text-sm no-underline transition-colors"
const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold no-underline transition-[background-color,transform] duration-150 active:scale-[0.97]"
const H2 = "m-0 font-heading text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl"

export function Landing() {
  return (
    <div className="min-h-screen bg-canvas px-3 py-4 text-ink sm:px-6 sm:py-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-14 rounded-shell bg-surface px-4 pb-10 pt-5 sm:px-8 md:gap-20 md:px-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="no-underline">
            <Logo />
            <span lang="kn" className="sr-only">ಮಂಡಿ ಸಾಥಿ</span>
          </Link>
          <nav aria-label="Primary" className="order-3 flex w-full flex-wrap gap-2 md:order-none md:w-auto">
            <a href="#demo" className={`${pill} bg-sky font-medium text-ink hover:bg-sky-strong hover:text-ink`}>How it works</a>
            <a href="#call" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>The call</a>
            <a href="#pooling" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>Pooling</a>
            <a href="#fpo" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>For FPOs</a>
          </nav>
          <a href="/login" className={`${btn} min-h-11 bg-sky-strong px-5 text-sm text-ink hover:bg-sky hover:text-ink`}>
            Try the demo dashboard <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink" />
          </a>
        </header>

        <main className="flex flex-col gap-14 md:gap-20">
          <section aria-labelledby="hero-title" className="flex flex-col gap-8">
            <div className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-2 text-center">
              <h1 id="hero-title" className="m-0 max-w-4xl font-heading text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">
                The mandi price is not what reaches the farmer
              </h1>
              <a href="#demo" className="text-base italic text-ink underline decoration-input-line underline-offset-4 hover:decoration-ink">Watch a call →</a>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="relative min-h-[460px] overflow-hidden rounded-bento bg-[#b33] sm:min-h-[520px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/tomato-crates.jpg" alt="Crates of red tomatoes at a wholesale market" className="absolute inset-0 h-full w-full object-cover" />
                <p className="absolute left-0 top-0 m-0 max-w-[78%] rounded-br-bento bg-surface pb-4 pr-6 font-heading text-2xl font-medium leading-snug sm:text-3xl">
                  One phone call shows what each way to sell{" "}
                  <span className="whitespace-nowrap rounded-full border-2 border-lime px-2">leaves in hand</span>
                </p>
                <div className="absolute right-3 top-3 hidden flex-col items-end gap-2 sm:flex">
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">crop /</span> Tomato · 15 qtl</span>
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">prices /</span> 11 Dec 2026</span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 rounded-[22px] bg-surface p-5 sm:right-auto sm:w-72">
                  <p className="m-0 font-heading text-4xl font-bold">₹4,000 <span className="text-lg font-medium">more</span></p>
                  <div className="mt-3 h-2 rounded-full bg-lime-soft" aria-hidden="true"><div className="h-full w-[94%] rounded-full bg-lime" /></div>
                  <p className="m-0 mt-2.5 text-sm leading-snug text-muted">for a 15-quintal Srinivaspur lot on a shared truck to Bangarpet, against selling locally</p>
                </div>
              </div>

              <div className="flex flex-col gap-4 rounded-bento bg-lime p-4 sm:flex-row sm:p-6">
                <figure className="m-0 flex min-w-0 flex-1 flex-col gap-3 rounded-[24px] bg-surface p-5">
                  <figcaption className="text-center font-heading text-xl font-semibold">On the call</figcaption>
                  <p lang="kn" className="m-0 max-w-[90%] rounded-2xl rounded-bl-sm bg-soft px-3 py-2 font-kn text-sm">
                    ಯಾವ ಬೆಳೆ ಮಾರಬೇಕು ಅಂತಿದ್ದೀರಾ?
                    <span lang="en" className="block font-sans text-xs text-muted-2">Which crop do you want to sell?</span>
                  </p>
                  <p lang="kn" className="m-0 max-w-[90%] self-end rounded-2xl rounded-br-sm bg-deep px-3 py-2 font-kn text-sm text-white">
                    ಟೊಮೇಟೊ, ಹದಿನೈದು ಕ್ವಿಂಟಾಲ್
                    <span lang="en" className="block font-sans text-xs text-lime">Tomato, 15 quintals</span>
                  </p>
                  <ul className="m-0 mt-auto list-none p-0 text-sm">
                    {example.map(([label, amount, confidence]) => (
                      <li key={label} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                        <span>
                          {label}
                          <span className="block text-xs text-muted-2">Confidence: {confidence}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold text-deep">{amount}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="m-0 text-xs text-muted-2">In hand after commission, transport and loss. A real engine result.</p>
                </figure>
                <div className="grid min-h-[300px] gap-4 sm:w-48 sm:grid-rows-2">
                  <div className="relative overflow-hidden rounded-[22px] bg-sky-strong">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/photos/ragi.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <p className="absolute inset-x-0 top-0 m-0 rounded-bl-[18px] bg-sky-strong px-3.5 py-3 font-heading text-base font-semibold leading-snug">Warehouse loan at 75% of value</p>
                    <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-xs">Ragi · storable</span>
                  </div>
                  <div className="relative overflow-hidden rounded-[22px] bg-deep">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/photos/truck.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <p className="absolute inset-x-0 bottom-0 m-0 rounded-tr-[18px] bg-deep px-3.5 py-3 font-heading text-base font-semibold leading-snug text-white">One truck, 47 of 50 qtl pooled</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="demo" aria-labelledby="demo-title" className="scroll-mt-4 rounded-bento bg-soft p-5 sm:p-8 md:p-10">
            <span className="inline-flex rounded-full bg-surface px-3.5 py-1.5 text-sm">Walkthrough</span>
            <h2 id="demo-title" className={`${H2} mt-4 max-w-2xl`}>See one request, from the call to the truck.</h2>
            <div className="mt-8">
              <DemoWalkthrough />
            </div>
          </section>

          <section aria-labelledby="problem-title" className="flex flex-col gap-6">
            <h2 id="problem-title" className={`${H2} max-w-3xl`}>
              Farmers with 10–20 quintals see better prices elsewhere and still sell locally. They lose{" "}
              <span className="rounded-full bg-lime px-3">₹5,000–20,000</span> a selling cycle.
            </h2>
            <p className="m-0 text-sm text-muted-2">Source: Tech4Bharat GAVS 2026, problem statement 6.1</p>
            <dl className="m-0 grid gap-5 md:grid-cols-3">
              {evidence.map(([figure, text, source, card, fig, src]) => (
                <div key={figure} className={`rounded-bento p-7 ${card}`}>
                  <dt className={`font-heading text-5xl font-bold ${fig}`}>{figure}</dt>
                  <dd className="m-0 mt-3 leading-relaxed">{text}</dd>
                  <dd className={`m-0 mt-3 text-xs ${src}`}>Source: {source}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-5 md:grid-cols-3">
              {reasons.map(([t, d]) => (
                <div key={t} className="rounded-bento border border-line p-6">
                  <h3 className="m-0 text-lg font-semibold">{t}</h3>
                  <p className="m-0 mt-2 leading-relaxed text-muted-2">{d}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="call" aria-labelledby="call-title" className="grid scroll-mt-4 gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-5 rounded-bento bg-soft p-6 sm:p-8">
              <span className="self-start rounded-full bg-surface px-3.5 py-1.5 text-sm">1 · The farmer</span>
              <h2 id="call-title" className={H2}>A missed call. No app, no typing.</h2>
              <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                {call.map(([verb, text]) => (
                  <li key={verb} className="rounded-[20px] bg-surface p-4">
                    <span className="font-heading text-lg font-semibold text-deep">{verb}</span>
                    <p className="m-0 mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div id="fpo" className="relative min-h-[460px] scroll-mt-4 overflow-hidden rounded-bento bg-deep">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/farmers-field.jpg" alt="Farmers working in a field" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute right-0 top-0 rounded-bl-bento bg-surface pb-4 pl-5">
                <span className="inline-flex rounded-full bg-deep px-3.5 py-1.5 text-sm text-white">2 · The FPO</span>
              </span>
              <div className="absolute inset-x-3 bottom-3 rounded-[22px] bg-surface p-6">
                <h2 className="m-0 font-heading text-2xl font-semibold leading-tight sm:text-3xl">Pools form on their own. The FPO confirms.</h2>
                <p className="m-0 mt-2 text-sm leading-relaxed text-muted">
                  Review requests and the pools proposed around you, set pickup details, and confirm. Every member gets a call and an SMS.
                </p>
                <a href="/login" className={`${btn} mt-4 min-h-11 bg-deep text-sm text-white hover:bg-ink hover:text-white`}>Open the demo dashboard</a>
              </div>
            </div>
          </section>

          <section id="pooling" aria-labelledby="pooling-title" className="grid scroll-mt-4 gap-5 md:grid-cols-[1.2fr_1fr]">
            <div className="flex flex-col gap-5 rounded-bento border border-line p-6 sm:p-8">
              <h2 id="pooling-title" className={H2}>Pooling makes the far mandi reachable.</h2>
              <p className="m-0 text-lg leading-relaxed text-muted">
                When farmers within <strong className="text-ink">15 km</strong> sell the same crop in the same week, their lots can share one truck of <strong className="text-ink">50 quintals</strong>. A pool is proposed once it is <strong className="text-ink">60% full</strong>. Pooled lots can also reach a warehouse loan at <strong className="text-ink">75%</strong> of the receipt value.
              </p>
              <p className="m-0 text-sm text-muted-2">
                Pilot crops: Ragi <span lang="kn" className="font-kn">ರಾಗಿ</span>, Tur <span lang="kn" className="font-kn">ತೊಗರಿ</span>, Tomato <span lang="kn" className="font-kn">ಟೊಮೆಟೊ</span>. Prices from the data.gov.in daily mandi feed and AGMARKNET history.
              </p>
            </div>
            <div className="flex flex-col justify-between gap-6 rounded-bento bg-deep p-6 text-on-dark sm:p-8">
              <h2 className="m-0 font-heading text-2xl font-semibold">What the agent will not do</h2>
              <ul className="m-0 list-none p-0">
                {rules.map((r) => (
                  <li key={r} className="border-t border-line-dark py-3 leading-relaxed text-on-dark-muted">{r}</li>
                ))}
              </ul>
            </div>
          </section>
        </main>

        <footer className="flex flex-col gap-4 border-t border-line pt-6 text-sm text-muted-2">
          <div className="flex flex-wrap justify-between gap-3">
            <span>Mandi Saathi · Team Quantum Pickles · Tech4Bharat GAVS 2026, problem 6.1</span>
            <span>Bolna · Sarvam · Next.js · Supabase · Android SMS gateway</span>
            <span>Distress? Tele-MANAS 14416</span>
          </div>
          <p className="m-0 text-xs">
            Photos from Wikimedia Commons:{" "}
            {credits.map(([title, author, license, url], n) => (
              <span key={url}>
                <a href={url} className="text-muted-2">{title}</a>, {author}, {license}{n < credits.length - 1 ? "; " : "."}
              </span>
            ))}
          </p>
        </footer>
      </div>
    </div>
  )
}
