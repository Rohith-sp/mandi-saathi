import { CALC_CONFIG } from "@/lib/calc/config"
import { Badge } from "@/components/ui/badge"
import { fmt, type Lang } from "@/lib/i18n"
import type { Dict } from "@/lib/i18n"
import type { DistrictForecast, RegionOption } from "@/lib/weather/alert"
import { SendWarning } from "./send-warning"

export function WeatherCard({
  regions,
  forecasts,
  lang,
  readOnly,
  t,
}: {
  regions: RegionOption[]
  forecasts: DistrictForecast[]
  lang: Lang
  readOnly: boolean
  t: Dict["weather"]
}) {
  const dayFmt = new Intl.DateTimeFormat(lang === "kn" ? "kn-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
  const label = (date: string) => {
    const [y, m, d] = date.split("-").map(Number)
    return dayFmt.format(new Date(Date.UTC(y, m - 1, d)))
  }
  const warningRegions = regions.map((r) => ({
    ...r,
    hasHeavyRain: forecasts.find((f) => f.district === r.district)?.days.some((d) => d.heavy) ?? false,
  }))

  return (
    <section className="rounded-bento border border-line bg-surface p-6">
      <h2 className="m-0 font-heading text-lg font-semibold text-ink">{t.title}</h2>
      <p className="m-0 mt-1 text-sm text-muted-2">{fmt(t.subtitle, { mm: CALC_CONFIG.HEAVY_RAIN_MM_PER_DAY })}</p>

      {regions.length === 0 ? (
        <p className="m-0 mt-4 text-sm text-muted">{t.noRegions}</p>
      ) : (
        <>
          <div className="mt-4 space-y-5">
            {forecasts.map((f) => (
              <div key={f.district}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-sm font-semibold text-ink">{f.district}</h3>
                  {f.days.some((d) => d.heavy) && <Badge tone="warning">{t.heavyBadge}</Badge>}
                </div>
                {f.days.length === 0 ? (
                  <p className="m-0 text-sm text-muted-2">{t.noData}</p>
                ) : (
                  <ul className="m-0 grid list-none grid-cols-7 gap-1 p-0">
                    {f.days.map((d) => (
                      <li
                        key={d.date}
                        title={fmt(t.dayTitle, { date: d.date, mm: Math.round(d.rainMm * 10) / 10 })}
                        className={`rounded-lg px-0.5 py-2 text-center ${
                          d.heavy ? "bg-accent-tint text-accent-ink" : "bg-soft text-muted"
                        }`}
                      >
                        <span className="block text-[10px] leading-tight">{label(d.date)}</span>
                        <span className={`mt-1 block text-sm ${d.heavy ? "font-bold" : "font-medium text-ink"}`}>
                          {Math.round(d.rainMm)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <SendWarning regions={warningRegions} readOnly={readOnly} t={t} />
        </>
      )}
    </section>
  )
}
