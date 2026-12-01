import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--lp-inter", display: "swap" })
const grotesk = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--lp-sg", display: "swap" })
const kannada = Noto_Sans_Kannada({ subsets: ["kannada", "latin"], weight: ["500", "600"], variable: "--lp-kn", display: "swap" })

const SG = "font-[family-name:var(--lp-sg)]"
const KN = "font-[family-name:var(--lp-kn)]"
const WRAP = "mx-auto max-w-[1200px] px-6"

const steps = [
  ["01", "Call and speak Kannada", "Crop, quantity, village, one question at a time. Bags are converted after asking the bag weight."],
  ["02", "Hear up to three options", "Ranked by money in hand after every cost, each with a confidence level. Stale prices are called out."],
  ["03", "Join a pool if it helps", "When nearby farmers sell the same crop that week, a shared truck or pooled deposit becomes reachable."],
  ["04", "Get it by SMS", "The same numbers arrive as a Kannada SMS to keep and show at home."],
]

const options = [
  ["Shared truck to far mandi", "Confidence: medium", "[₹ net]"],
  ["Sell locally", "Confidence: high", "[₹ net]"],
  ["Store + warehouse loan", "Range P10–P90 · low", "[₹ range]"],
]

const pains = [
  ["Transport does not scale down", "A truck costs about the same for 10 quintals as for 50, so a small lot loses most of the price gain.",
    <><rect x="1" y="7" width="15" height="10" rx="1" /><path d="M16 10h4l3 3v4h-7z" /><circle cx="6" cy="18" r="2" /><circle cx="19" cy="18" r="2" /></>],
  ["Storage credit has a floor", "Pledge loans against e-NWR receipts exist, but the minimum loan is ₹1 lakh. One small lot rarely reaches it.",
    <><path d="M3 21h18" /><path d="M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /></>],
  ["Debt ties the farmer to the trader", "Input credit decides where he sells. The call shows what each option leaves after the debt.",
    <><path d="M12 1v22" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>],
]

const stats = [
  ["15 km", "Same crop, same week, within this radius", "text-[#166534]"],
  ["50 qtl", "One truck’s capacity, shared by members", "text-[#166534]"],
  ["60%", "Fill at which a truck pool is proposed", "text-[#166534]"],
  ["75%", "Loan-to-value on e-NWR warehouse receipts", "text-[#B45309]"],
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

const navLink = "inline-flex min-h-[44px] items-center text-[#374151] no-underline hover:text-[#14532D]"
const h2 = `m-0 ${SG} font-bold tracking-[-0.01em]`

export function Landing() {
  return (
    <div className={`${inter.variable} ${grotesk.variable} ${kannada.variable} min-h-screen bg-white font-[family-name:var(--lp-inter)] text-[#0F1F17]`}>
      <header className="border-b border-[#E5E7EB] bg-white">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-4 py-4`}>
          <div className="flex items-center gap-[10px]">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#166534]">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22V12" /><path d="M12 12C12 7 8 4 4 4c0 5 3 8 8 8z" /><path d="M12 12c0-4 3-7 8-7 0 4-3 7-8 7z" /></svg>
            </div>
            <span className={`${SG} text-xl font-bold`}>Mandi Saathi</span>
            <span className={`${KN} text-sm text-[#4B5563]`}>ಮಂಡಿ ಸಾಥಿ</span>
          </div>
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
            <a href="#how" className={navLink}>How it works</a>
            <a href="#pooling" className={navLink}>Pooling</a>
            <a href="#fpo" className={navLink}>For FPOs</a>
            <a href="/login" className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0F1F17] px-4 py-[10px] font-medium text-white no-underline hover:text-white">Operator login</a>
          </nav>
        </div>
      </header>

      <section className={`${WRAP} flex flex-wrap items-center gap-12 pb-16 pt-[72px]`}>
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
          <span className="self-start rounded-full bg-[#ECFDF3] px-3 py-[6px] text-[13px] font-semibold uppercase tracking-[0.04em] text-[#166534]">Kannada voice advice for small farmers</span>
          <h1 className={`m-0 ${SG} text-[40px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[56px]`}>Know what each sale leaves in your hand.</h1>
          <p className="m-0 max-w-[560px] text-[19px] leading-[1.6] text-[#374151]">A farmer calls from any phone and speaks in Kannada. Mandi Saathi compares selling locally, at a farther mandi, in a shared truck, or storing with a warehouse loan, after commission, transport, spoilage and interest. The decision stays with the farmer.</p>
          <div className="flex flex-wrap gap-3">
            <a href="#how" className="rounded-[10px] bg-[#166534] px-[22px] py-[14px] text-base font-semibold text-white no-underline hover:text-white">See how a call works</a>
            <a href="/requests" className="rounded-[10px] border border-[#D1D5DB] px-[22px] py-[14px] text-base font-semibold text-[#0F1F17] no-underline hover:text-[#0F1F17]">View FPO dashboard</a>
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_380px] justify-center">
          <div className="box-border flex w-full max-w-[400px] flex-col gap-4 rounded-3xl bg-[#0F1F17] p-6 text-[#F9FAFB] shadow-[0_24px_48px_rgba(15,31,23,0.18)]">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-[#A7B3AC]">Advice call · 15 qtl ragi</span>
              <span className="rounded-full bg-[#1F3A2B] px-[10px] py-1 text-xs text-[#86EFAC]">Live</span>
            </div>
            <p className={`m-0 ${KN} text-[17px] leading-[1.6]`}>ನಿಮ್ಮ ಕೈಗೆ ಬರುವ ಹಣ, ಮೂರು ಆಯ್ಕೆಗಳು:</p>
            <div className="flex flex-col gap-[10px]">
              {options.map(([t, c, v]) => (
                <div key={t} className="flex justify-between gap-3 rounded-[14px] bg-[#1A2E23] px-4 py-[14px]">
                  <div className="flex flex-col gap-1"><span className="font-semibold">{t}</span><span className="text-[13px] text-[#A7B3AC]">{c}</span></div>
                  <span className={`${SG} font-semibold`}>{v}</span>
                </div>
              ))}
            </div>
            <p className="m-0 text-[13px] text-[#A7B3AC]">“The decision is yours.” Same numbers arrive by SMS.</p>
          </div>
        </div>
      </section>

      <section id="how" className="border-y border-[#E5E7EB] bg-[#F6F8F7]">
        <div className={`${WRAP} flex flex-col gap-10 py-[72px]`}>
          <div className="flex max-w-[640px] flex-col gap-3">
            <h2 className={`${h2} text-[28px] sm:text-4xl`}>One phone call. No app, no typing.</h2>
            <p className="m-0 text-[17px] leading-[1.6] text-[#4B5563]">The voice agent only listens and speaks. Every amount comes from our calculation engine, never from the language model.</p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
            {steps.map(([n, t, d]) => (
              <div key={n} className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-6">
                <span className={`${SG} text-sm font-semibold text-[#166534]`}>{n}</span>
                <h3 className="m-0 text-[19px]">{t}</h3>
                <p className="m-0 leading-[1.6] text-[#4B5563]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pooling" className={`${WRAP} flex flex-wrap items-start gap-12 py-[72px]`}>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
          <h2 className={`${h2} text-[28px] sm:text-4xl`}>Why price apps aren’t enough</h2>
          <p className="m-0 text-[17px] leading-[1.6] text-[#4B5563]">Small farmers with 10–20 quintals usually sell to the local trader at that day’s quote. They can see better prices elsewhere and still can’t reach them.</p>
          <div className="mt-2 grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-[6px] rounded-[14px] bg-[#FEF3C7] p-5"><span className={`${SG} text-[28px] font-bold text-[#92400E]`}>₹5k–20k</span><span className="text-sm leading-[1.5] text-[#78350F]">lost per selling cycle</span></div>
            <div className="flex flex-col gap-[6px] rounded-[14px] bg-[#ECFDF3] p-5"><span className={`${SG} text-[28px] font-bold text-[#166534]`}>20–30%</span><span className="text-sm leading-[1.5] text-[#14532D]">post-harvest loss from storage and timing</span></div>
          </div>
          <span className="text-[13px] text-[#4B5563]">Source: Tech4Bharat GAVS 2026 problem statement 6.1</span>
        </div>
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-4">
          {pains.map(([t, d, icon], i) => (
            <div key={i} className="flex gap-4 rounded-[14px] border border-[#E5E7EB] p-5">
              <svg className="flex-none" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#B45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
              <div className="flex flex-col gap-[6px]"><strong>{t as string}</strong><span className="leading-[1.6] text-[#4B5563]">{d as string}</span></div>
            </div>
          ))}
        </div>
      </section>

      <section className={`${WRAP} flex flex-col gap-6 pb-[72px]`}>
        <h2 className={`${h2} text-[28px]`}>How pooling works</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
          {stats.map(([v, d, c]) => (
            <div key={v} className="flex flex-col gap-[6px] rounded-[14px] border border-[#E5E7EB] p-5">
              <span className={`${SG} text-[30px] font-bold ${c}`}>{v}</span>
              <span className="leading-[1.5] text-[#4B5563]">{d}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-stretch gap-6">
          <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-[14px] rounded-2xl bg-[#F6F8F7] p-6">
            <strong className="text-[17px]">Crops in the pilot</strong>
            <div className="flex flex-wrap gap-[10px]">
              {crops.map(([en, kn, k]) => (
                <span key={en} className="rounded-full border border-[#E5E7EB] bg-white px-[14px] py-2">{en} <span className={`${KN} text-[#4B5563]`}>{kn}</span> · {k}</span>
              ))}
            </div>
            <span className="text-sm text-[#4B5563]">Prices: data.gov.in daily mandi feed, AGMARKNET history.</span>
          </div>
          <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3 rounded-2xl bg-[#F6F8F7] p-6">
            <strong className="text-[17px]">What the agent never does</strong>
            {never.map((n) => <span key={n} className="text-[#374151]">✓ {n}</span>)}
          </div>
        </div>
      </section>

      <section id="fpo" className="bg-[#0F1F17] text-[#F9FAFB]">
        <div className={`${WRAP} flex flex-wrap items-center gap-10 py-[72px]`}>
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
            <h2 className={`${h2} text-[28px] sm:text-4xl`}>For FPO operators</h2>
            <p className="m-0 text-[17px] leading-[1.6] text-[#C9D3CD]">See your farmers’ sale requests, review proposed pools within 15 km, set pickup details and confirm. Members get a call and an SMS.</p>
            <a href="/requests" className="self-start rounded-[10px] bg-white px-[22px] py-[14px] font-semibold text-[#0F1F17] no-underline hover:text-[#0F1F17]">Open dashboard</a>
          </div>
          <div className="grid min-w-0 flex-[1_1_420px] grid-cols-2 gap-4">
            {fpoCards.map(([t, d]) => (
              <div key={t} className="flex flex-col gap-[6px] rounded-[14px] border border-[#2B4436] p-5"><strong>{t}</strong><span className="text-sm text-[#C9D3CD]">{d}</span></div>
            ))}
          </div>
        </div>
      </section>

      <footer className={`${WRAP} flex flex-wrap justify-between gap-3 py-8 text-sm text-[#4B5563]`}>
        <span>Mandi Saathi · Team Quantum Pickles · Tech4Bharat (GAVS 2026), Problem 6.1</span>
        <span>Built on Bolna · Sarvam · Next.js · Supabase · Twilio</span>
        <span>Distress? Tele-MANAS 14416</span>
      </footer>
    </div>
  )
}
