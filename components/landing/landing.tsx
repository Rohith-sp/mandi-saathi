import Image from "next/image"
import Link from "next/link"
import { Logo, LogoMark } from "@/components/brand/logo"
import { Mascot } from "@/components/brand/mascot"
import { LangToggle } from "@/components/brand/lang-toggle"
import { Rich } from "@/lib/i18n/rich"
import { getT } from "@/lib/i18n/server"
import { DemoWalkthrough } from "./demo-walkthrough"
import { SectionNav } from "./section-nav"
import tomatoCrates from "@/public/photos/tomato-crates.jpg"
import ragi from "@/public/photos/ragi.jpg"
import truck from "@/public/photos/truck.jpg"
import farmersField from "@/public/photos/farmers-field.jpg"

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

const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold no-underline transition-[background-color,transform] duration-150 active:scale-[0.97]"
const H2 = "m-0 font-heading text-3xl font-semibold leading-tight tracking-tight text-balance sm:text-4xl"
const eyebrow = "inline-flex self-start rounded-full bg-soft px-3.5 py-1.5 text-sm font-medium text-deep"
const section = "flex scroll-mt-36 flex-col gap-6"
const footHead = "m-0 text-sm font-semibold text-ink"

export async function Landing() {
  const { lang, t: all } = await getT()
  const t = all.landing
  const isKn = lang === "kn"
  const navItems = [
    { id: "problem", label: t.theProblem },
    { id: "call", label: t.theCall },
    { id: "pooling", label: t.pooling },
    { id: "demo", label: t.howItWorks },
  ]
  return (
    <div className="min-h-screen bg-canvas px-3 py-4 text-ink sm:px-6 sm:py-8">
      <div className="mx-auto flex max-w-[1840px] flex-col gap-14 overflow-clip rounded-shell bg-surface px-4 pb-10 pt-5 sm:px-8 md:gap-20 md:px-10 xl:px-14">
        <header className="sticky top-0 z-40 -mx-4 -mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line/70 bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8 md:-mx-10 md:px-10 xl:-mx-14 xl:px-14">
          <Link href="/" className="group no-underline">
            <span className="inline-flex items-center gap-2.5">
              <LogoMark size={44} />
              <span className="sr-only font-heading text-xl font-bold text-ink sm:not-sr-only">Mandi Saathi</span>
            </span>
            <span lang="kn" className="sr-only">ಮಂಡಿ ಸಾಥಿ</span>
          </Link>
          <SectionNav label={all.nav.primary} items={navItems} />
          <div className="flex items-center gap-2 sm:gap-3">
            <LangToggle lang={lang} label={all.lang.label} />
            <a href="/login" className={`${btn} min-h-11 bg-sky-strong px-4 text-sm text-ink hover:bg-sky hover:text-ink sm:px-5`}>
              <span className="sm:hidden">{t.loginShort}</span>
              <span className="hidden sm:inline">{t.operatorLogin}</span> <span aria-hidden="true">→</span>
            </a>
          </div>
        </header>

        <main className="flex flex-col gap-14 md:gap-20">
          <section aria-labelledby="hero-title" className="flex flex-col gap-8">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center">
              <Mascot size={136} className="hidden shrink-0 sm:block" />
              <h1 id="hero-title" className="m-0 max-w-4xl font-heading text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">
                {t.heroTitle}
              </h1>
              <a href="#demo" className="w-full text-base italic text-ink underline decoration-input-line underline-offset-4 hover:decoration-ink">{t.watch}</a>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="relative min-h-[460px] overflow-hidden rounded-bento bg-soft sm:min-h-[520px] xl:min-h-[600px]">
                <Image src={tomatoCrates} alt={t.heroPhotoAlt} fill loading="eager" fetchPriority="high" placeholder="blur" sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
                <p className="absolute left-0 top-0 m-0 max-w-[78%] rounded-br-bento bg-surface pb-4 pl-5 pr-6 pt-4 sm:pl-6 sm:pt-5 font-heading text-2xl font-medium leading-snug sm:text-3xl">
                  {t.heroLine}{" "}
                  <span className="rounded-full border-2 border-lime px-2 [box-decoration-break:clone] sm:whitespace-nowrap">{t.heroPill}</span>
                </p>
                <div className="absolute bottom-3 right-3 hidden flex-col items-end gap-2 sm:flex lg:hidden xl:flex">
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">{t.chipCrop}</span> {t.chipCropValue}</span>
                  <span className="rounded-full bg-surface px-3.5 py-1.5 text-xs"><span className="text-muted-2">{t.chipPrices}</span> {t.chipPricesValue}</span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 rounded-[22px] bg-surface p-5 sm:right-auto sm:w-72">
                  <p className="m-0 font-heading text-4xl font-bold">₹4,000 <span className="text-lg font-medium">{t.more}</span></p>
                  <div className="mt-3 h-2 rounded-full bg-lime-soft" aria-hidden="true"><div className="h-full w-[94%] rounded-full bg-lime" /></div>
                  <p className="m-0 mt-2.5 text-sm leading-snug text-muted">{t.moreNote}</p>
                </div>
              </div>

              <div className="flex flex-col gap-4 rounded-bento bg-lime p-4 sm:flex-row sm:p-6 lg:flex-col xl:flex-row">
                <figure className="m-0 flex min-w-0 flex-1 flex-col justify-between gap-4 rounded-[24px] bg-surface p-5">
                  <figcaption className="text-center font-heading text-xl font-semibold">{t.onTheCall}</figcaption>
                  <div className="flex flex-col gap-3">
                  <p lang="kn" className="m-0 max-w-[90%] rounded-2xl rounded-bl-sm bg-soft px-3 py-2 font-kn text-sm">
                    {t.kannadaQ}
                    {!isKn && <span lang="en" className="block font-sans text-xs text-muted-2">Which crop do you want to sell?</span>}
                  </p>
                  <p lang="kn" className="m-0 max-w-[90%] self-end rounded-2xl rounded-br-sm bg-deep px-3 py-2 font-kn text-sm text-white">
                    {t.kannadaA}
                    {!isKn && <span lang="en" className="block font-sans text-xs text-lime">Tomato, 15 quintals</span>}
                  </p>
                  </div>
                  <ul className="m-0 list-none p-0 text-sm">
                    {exampleAmounts.map((amount, n) => (
                      <li key={n} className="flex justify-between gap-3 border-b border-line py-2 last:border-0">
                        <span className="min-w-0">
                          {t.exampleLabels[n]}
                          <span className="block text-xs text-muted-2">{t.confidence} {t.exampleConf[n]}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold text-deep">{amount}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="m-0 text-xs text-muted-2">{t.exampleNote}</p>
                </figure>
                <div className="grid min-h-[300px] gap-4 sm:w-48 sm:shrink-0 sm:grid-rows-2 lg:min-h-[200px] lg:w-auto lg:grid-cols-2 lg:grid-rows-1 xl:min-h-[300px] xl:w-48 xl:grid-cols-1 xl:grid-rows-2">
                  <div className="relative overflow-hidden rounded-[22px] bg-sky-strong">
                    <Image src={ragi} alt="" fill placeholder="blur" sizes="(min-width: 640px) 192px, 100vw" className="object-cover" />
                    <p className="absolute inset-x-0 top-0 m-0 rounded-bl-[18px] bg-sky-strong px-3.5 py-3 font-heading text-base font-semibold leading-snug">{t.ragiLoan}</p>
                    <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1 text-xs">{t.ragiTag}</span>
                  </div>
                  <div className="relative overflow-hidden rounded-[22px] bg-deep">
                    <Image src={truck} alt="" fill placeholder="blur" sizes="(min-width: 640px) 192px, 100vw" className="object-cover" />
                    <p className="absolute inset-x-0 bottom-0 m-0 rounded-tr-[18px] bg-deep px-3.5 py-3 font-heading text-base font-semibold leading-snug text-white">{t.truckPool}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="problem" aria-labelledby="problem-title" className={section}>
            <span className={eyebrow}>{t.problemBadge}</span>
            <h2 id="problem-title" className={`${H2} max-w-3xl`}>
              {t.problemA}{" "}
              <span className="whitespace-nowrap rounded-full bg-lime px-3">₹5,000–20,000</span> {t.problemB}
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
              {t.reasons.map(([title, text]) => (
                <div key={title} className="rounded-bento border border-line p-6">
                  <h3 className="m-0 text-lg font-semibold">{title}</h3>
                  <p className="m-0 mt-2 leading-relaxed text-muted-2">{text}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="call" aria-labelledby="call-title" className={section}>
            <span className={eyebrow}>{t.farmerBadge}</span>
            <h2 id="call-title" className={`${H2} max-w-3xl`}>{t.callTitle}</h2>
            <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
              <ol className="m-0 grid list-none gap-3 rounded-bento bg-soft p-4 sm:grid-cols-2 sm:p-6">
                {t.call.map(([verb, text], n) => (
                  <li key={verb} className="rounded-[20px] bg-surface p-5">
                    <span className="font-heading text-lg font-semibold text-deep">
                      <span className="mr-2 text-muted-2">{n + 1}</span>
                      {verb}
                    </span>
                    <p className="m-0 mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                  </li>
                ))}
              </ol>
              <div className="flex flex-col gap-4 rounded-bento bg-deep p-6 text-on-dark sm:p-8">
                <h3 className="m-0 font-heading text-2xl font-semibold">{t.rulesTitle}</h3>
                <ul className="m-0 list-none p-0">
                  {t.rules.map((r) => (
                    <li key={r} className="border-t border-line-dark py-3 leading-relaxed text-on-dark-muted">{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section id="pooling" aria-labelledby="pooling-title" className={section}>
            <span className={eyebrow}>{t.poolingBadge}</span>
            <h2 id="pooling-title" className={`${H2} max-w-3xl`}>{t.poolingTitle}</h2>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="flex flex-col justify-between gap-5 rounded-bento border border-line p-6 sm:p-8">
                <p className="m-0 text-lg leading-relaxed text-muted xl:text-xl">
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
              <div className="relative min-h-[420px] overflow-hidden rounded-bento bg-soft">
                <Image src={farmersField} alt={t.fieldsPhotoAlt} fill placeholder="blur" sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
                <span className="absolute right-0 top-0 rounded-bl-bento bg-surface pb-3 pl-4 pr-4 pt-4">
                  <span className="inline-flex rounded-full bg-deep px-3.5 py-1.5 text-sm text-white">{t.fpoBadge}</span>
                </span>
                <div className="absolute inset-x-3 bottom-3 rounded-[22px] bg-surface p-6">
                  <h3 className="m-0 font-heading text-2xl font-semibold leading-tight sm:text-3xl">{t.fpoTitle}</h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-muted">{t.fpoText}</p>
                  <a href="/login" className={`${btn} mt-4 min-h-11 bg-deep text-sm text-white hover:bg-ink hover:text-white`}>{t.openDashboard}</a>
                </div>
              </div>
            </div>
          </section>

          <section id="demo" aria-labelledby="demo-title" className={section}>
            <span className={eyebrow}>{t.walkthroughBadge}</span>
            <h2 id="demo-title" className={`${H2} max-w-3xl`}>{t.walkthroughTitle}</h2>
            <div className="rounded-bento bg-soft p-5 sm:p-8 md:p-10">
              <DemoWalkthrough lang={lang} t={all.walk} />
            </div>
          </section>
        </main>

        <footer className="grid gap-8 border-t border-line pt-8 text-sm text-muted-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-3">
            <Logo />
            <p className="m-0 max-w-sm leading-relaxed text-muted">{t.footerTagline}</p>
            <p className="m-0 text-xs">{t.footerTeam}</p>
          </div>
          <nav aria-label={t.footerOnPage} className="flex flex-col gap-3">
            <h2 className={footHead}>{t.footerOnPage}</h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {navItems.map(({ id, label }) => (
                <li key={id}><a href={`#${id}`} className="text-muted-2 no-underline hover:text-ink hover:underline">{label}</a></li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-col gap-3">
            <h2 className={footHead}>{t.footerBuiltWith}</h2>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {t.footerStack.split(" · ").map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className={footHead}>{t.footerHelp}</h2>
            <p className="m-0 leading-relaxed">{t.distress}</p>
            <a href="/login" className="self-start text-ink no-underline hover:underline">{t.operatorLogin} <span aria-hidden="true">→</span></a>
          </div>
          <p className="col-span-full m-0 border-t border-line pt-5 text-xs leading-relaxed">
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
