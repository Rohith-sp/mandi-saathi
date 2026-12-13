import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { Mascot } from "@/components/brand/mascot"
import { LangToggle } from "@/components/brand/lang-toggle"
import { Rich } from "@/lib/i18n/rich"
import { getT } from "@/lib/i18n/server"
import { DemoWalkthrough } from "./demo-walkthrough"

// Bento layout (13 Dec redesign): one white shell on a grey-green canvas,
// rounded cards in deep green, lime and soft blue, photo cards with
// cut-out labels. Every amount is real engine output or a sourced figure.

// A real /api/advise result (engine output, not illustrative): 15 qtl tomato,
// Srinivaspur, prices of 11 Dec 2026, computed 12 Dec 2026.
const exampleAmounts = ["₹17,200", "₹16,000", "₹13,200"]

// Figure, source name and colours; the sentence beside each figure is in the dictionary.
const evidence = [
  ["23×", "AGMARKNET", "bg-deep text-white", "text-lime", "text-on-dark-muted"],
  ["33%", "RBI Working Paper 08/2024", "bg-soft", "text-ink", "text-muted-2"],
  ["11.6%", "NABCONS 2022 for MoFPI", "bg-sky", "text-ink", "text-muted"],
] as const

// Photo credits: author, licence, url. Titles are in the dictionary (same order).
const credits = [
  ["McKay Savage", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:India_-_Koyambedu_Market_-_Tomatoes_02_(3987058522).jpg"],
  ["Sengai Podhuvan", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Food_grain_finger_millet.jpg"],
  ["Prateek Rungta", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Eicher_Truck_at_Azadpur_Vegetable_Market.jpg"],
  ["Ksd5", "CC0", "https://commons.wikimedia.org/wiki/File:Indian_farmers.jpg"],
  ["T. R. Shankar Raman", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Tomato_farm_Chamarajanagar_District_IMG20170828084351.jpg"],
]

// Pilot crops as [English, Kannada]; English mode shows both, Kannada mode only Kannada.
const pilotCrops = [["Ragi", "ರಾಗಿ"], ["Tomato", "ಟೊಮೆಟೊ"], ["Mango", "ಮಾವು"]]

const pill = "inline-flex shrink-0 whitespace-nowrap min-h-10 items-center rounded-full px-4 text-sm no-underline transition-colors"
const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold no-underline transition-[background-color,transform] duration-150 active:scale-[0.97]"
const H2 = "m-0 font-heading text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl"

export async function Landing() {
  const { lang, t: all } = await getT()
  const t = all.landing
  const isKn = lang === "kn"
  return (
    <div className="min-h-screen bg-canvas px-3 py-4 text-ink sm:px-6 sm:py-8">
      <div className="mx-auto flex max-w-[1840px] flex-col gap-14 rounded-shell bg-surface px-4 pb-10 pt-5 sm:px-8 md:gap-20 md:px-10 xl:px-14">
        <header className="sticky top-0 z-40 -mx-4 -mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-t-shell border-b border-line/70 bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8 md:-mx-10 md:px-10 xl:-mx-14 xl:px-14">
          <Link href="/" className="no-underline">
            <Logo />
            <span lang="kn" className="sr-only">ಮಂಡಿ ಸಾಥಿ</span>
          </Link>
          <nav aria-label={all.nav.primary} className="order-3 -mx-1 hidden w-[calc(100%+0.5rem)] gap-2 sm:flex overflow-x-auto px-1 [scrollbar-width:none] md:order-none md:mx-0 md:w-auto md:overflow-visible md:px-0">
            <a href="#demo" className={`${pill} bg-sky font-medium text-ink hover:bg-sky-strong hover:text-ink`}>{t.howItWorks}</a>
            <a href="#call" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>{t.theCall}</a>
            <a href="#pooling" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>{t.pooling}</a>
            <a href="#fpo" className={`${pill} bg-soft text-ink hover:bg-lime-soft hover:text-ink`}>{t.forFpos}</a>
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <LangToggle lang={lang} label={all.lang.label} />
            <a href="/login" className={`${btn} min-h-11 bg-sky-strong px-5 text-sm text-ink hover:bg-sky hover:text-ink`}>
              {t.operatorLogin} <span aria-hidden="true">→</span>
            </a>
          </div>
        </header>

        <main className="flex flex-col gap-14 md:gap-20">
          <section aria-labelledby="hero-title" className="flex flex-col gap-8">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center">
              <Mascot size={96} className="hidden shrink-0 sm:block" />
              <h1 id="hero-title" className="m-0 max-w-4xl font-heading text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">
                {t.heroTitle}
              </h1>
              <a href="#demo" className="text-base italic text-ink underline decoration-input-line underline-offset-4 hover:decoration-ink">{t.watch}</a>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="relative min-h-[460px] overflow-hidden rounded-bento bg-soft sm:min-h-[520px] xl:min-h-[600px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/photos/tomato-crates.jpg" alt={t.heroPhotoAlt} fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
                <p className="absolute left-0 top-0 m-0 max-w-[78%] rounded-br-bento bg-surface pb-4 pl-5 pr-6 pt-4 sm:pl-6 sm:pt-5 font-heading text-2xl font-medium leading-snug sm:text-3xl">
                  {t.heroLine}{" "}
                  <span className="rounded-full border-2 border-lime px-2 [box-decoration-break:clone] sm:whitespace-nowrap">{t.heroPill}</span>
                </p>
                <div className="absolute right-3 top-3 hidden flex-col items-end gap-2 sm:flex">
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">{t.chipCrop}</span> {t.chipCropValue}</span>
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">{t.chipPrices}</span> {t.chipPricesValue}</span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 rounded-[22px] bg-surface p-5 sm:right-auto sm:w-72">
                  <p className="m-0 font-heading text-4xl font-bold">₹4,000 <span className="text-lg font-medium">{t.more}</span></p>
                  <div className="mt-3 h-2 rounded-full bg-lime-soft" aria-hidden="true"><div className="h-full w-[94%] rounded-full bg-lime" /></div>
                  <p className="m-0 mt-2.5 text-sm leading-snug text-muted">{t.moreNote}</p>
                </div>
              </div>

              <div className="flex flex-col gap-4 rounded-bento bg-lime p-4 sm:flex-row sm:p-6">
                <figure className="m-0 flex min-w-0 flex-1 flex-col gap-3 rounded-[24px] bg-surface p-5">
                  <figcaption className="text-center font-heading text-xl font-semibold">{t.onTheCall}</figcaption>
                  <p lang="kn" className="m-0 max-w-[90%] rounded-2xl rounded-bl-sm bg-soft px-3 py-2 font-kn text-sm">
                    {t.kannadaQ}
                    {!isKn && <span lang="en" className="block font-sans text-xs text-muted-2">Which crop do you want to sell?</span>}
                  </p>
                  <p lang="kn" className="m-0 max-w-[90%] self-end rounded-2xl rounded-br-sm bg-deep px-3 py-2 font-kn text-sm text-white">
                    {t.kannadaA}
                    {!isKn && <span lang="en" className="block font-sans text-xs text-lime">Tomato, 15 quintals</span>}
                  </p>
                  <ul className="m-0 mt-auto list-none p-0 text-sm">
                    {exampleAmounts.map((amount, n) => (
                      <li key={n} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                        <span>
                          {t.exampleLabels[n]}
                          <span className="block text-xs text-muted-2">{t.confidence} {t.exampleConf[n]}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold text-deep">{amount}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="m-0 text-xs text-muted-2">{t.exampleNote}</p>
                </figure>
                <div className="grid min-h-[300px] gap-4 sm:w-48 sm:grid-rows-2">
                  <div className="relative overflow-hidden rounded-[22px] bg-sky-strong">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/photos/ragi.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <p className="absolute inset-x-0 top-0 m-0 rounded-bl-[18px] bg-sky-strong px-3.5 py-3 font-heading text-base font-semibold leading-snug">{t.ragiLoan}</p>
                    <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-xs">{t.ragiTag}</span>
                  </div>
                  <div className="relative overflow-hidden rounded-[22px] bg-deep">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/photos/truck.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <p className="absolute inset-x-0 bottom-0 m-0 rounded-tr-[18px] bg-deep px-3.5 py-3 font-heading text-base font-semibold leading-snug text-white">{t.truckPool}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="demo" aria-labelledby="demo-title" className="scroll-mt-36 rounded-bento bg-soft p-5 sm:p-8 md:p-10">
            <span className="inline-flex rounded-full bg-surface px-3.5 py-1.5 text-sm">{t.walkthroughBadge}</span>
            <h2 id="demo-title" className={`${H2} mt-4 max-w-2xl`}>{t.walkthroughTitle}</h2>
            <div className="mt-8">
              <DemoWalkthrough lang={lang} t={all.walk} />
            </div>
          </section>

          <section aria-labelledby="problem-title" className="flex flex-col gap-6">
            <h2 id="problem-title" className={`${H2} max-w-3xl`}>
              {t.problemA}{" "}
              <span className="rounded-full bg-lime px-3">₹5,000–20,000</span> {t.problemB}
            </h2>
            <p className="m-0 text-sm text-muted-2">{t.problemSource}</p>
            <dl className="m-0 grid gap-5 md:grid-cols-3">
              {evidence.map(([figure, source, card, fig, src], n) => (
                <div key={figure} className={`rounded-bento p-7 ${card}`}>
                  <dt className={`font-heading text-5xl font-bold ${fig}`}>{figure}</dt>
                  <dd className="m-0 mt-3 leading-relaxed">{t.evidence[n]}</dd>
                  <dd className={`m-0 mt-3 text-xs ${src}`}>{t.source} {source}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-5 md:grid-cols-3">
              {t.reasons.map(([t, d]) => (
                <div key={t} className="rounded-bento border border-line p-6">
                  <h3 className="m-0 text-lg font-semibold">{t}</h3>
                  <p className="m-0 mt-2 leading-relaxed text-muted-2">{d}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="call" aria-labelledby="call-title" className="grid scroll-mt-36 gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-5 rounded-bento bg-soft p-6 sm:p-8">
              <span className="self-start rounded-full bg-surface px-3.5 py-1.5 text-sm">{t.farmerBadge}</span>
              <h2 id="call-title" className={H2}>{t.callTitle}</h2>
              <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                {t.call.map(([verb, text]) => (
                  <li key={verb} className="rounded-[20px] bg-surface p-4">
                    <span className="font-heading text-lg font-semibold text-deep">{verb}</span>
                    <p className="m-0 mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div id="fpo" className="relative min-h-[460px] scroll-mt-36 overflow-hidden rounded-bento bg-deep">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/photos/farmers-field.jpg" alt={t.fieldsPhotoAlt} className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute right-0 top-0 rounded-bl-bento bg-surface pb-3 pl-4 pr-4 pt-4">
                <span className="inline-flex rounded-full bg-deep px-3.5 py-1.5 text-sm text-white">{t.fpoBadge}</span>
              </span>
              <div className="absolute inset-x-3 bottom-3 rounded-[22px] bg-surface p-6">
                <h2 className="m-0 font-heading text-2xl font-semibold leading-tight sm:text-3xl">{t.fpoTitle}</h2>
                <p className="m-0 mt-2 text-sm leading-relaxed text-muted">
                  {t.fpoText}
                </p>
                <a href="/login" className={`${btn} mt-4 min-h-11 bg-deep text-sm text-white hover:bg-ink hover:text-white`}>{t.openDemo}</a>
              </div>
            </div>
          </section>

          <section id="pooling" aria-labelledby="pooling-title" className="grid scroll-mt-36 gap-5 md:grid-cols-[1.2fr_1fr]">
            <div className="flex flex-col gap-5 rounded-bento border border-line p-6 sm:p-8">
              <h2 id="pooling-title" className={H2}>{t.poolingTitle}</h2>
              <p className="m-0 text-lg leading-relaxed text-muted">
                <Rich text={t.poolingText} boldClassName="font-bold text-ink" />
              </p>
              <p className="m-0 text-sm text-muted-2">
                {t.pilotCrops}{" "}
                {pilotCrops.map(([e, k], n) => (
                  <span key={e}>
                    {!isKn && <>{e} </>}
                    <span lang="kn" className="font-kn">{k}</span>
                    {n < pilotCrops.length - 1 ? ", " : ". "}
                  </span>
                ))}
                {t.pricesFrom}
              </p>
            </div>
            <div className="flex flex-col justify-between gap-6 rounded-bento bg-deep p-6 text-on-dark sm:p-8">
              <h2 className="m-0 font-heading text-2xl font-semibold">{t.rulesTitle}</h2>
              <ul className="m-0 list-none p-0">
                {t.rules.map((r) => (
                  <li key={r} className="border-t border-line-dark py-3 leading-relaxed text-on-dark-muted">{r}</li>
                ))}
              </ul>
            </div>
          </section>
        </main>

        <footer className="flex flex-col gap-4 border-t border-line pt-6 text-sm text-muted-2">
          <div className="flex flex-wrap justify-between gap-3">
            <span>{t.footerTeam}</span>
            <span>{t.footerStack}</span>
            <span>{t.distress}</span>
          </div>
          <p className="m-0 text-xs">
            {t.photosFrom}{" "}
            {credits.map(([author, license, url], n) => (
              <span key={url}>
                <a href={url} className="text-muted-2">{t.creditTitles[n]}</a>, {author}, {license}{n < credits.length - 1 ? "; " : "."}
              </span>
            ))}
          </p>
        </footer>
      </div>
    </div>
  )
}
