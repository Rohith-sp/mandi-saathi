import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

export const alt = "Mandi Saathi: what each selling option leaves in a small farmer's hand"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// Link-preview card. Real engine result (tomato, 15 qtl, Srinivaspur, prices of 11 Dec 2026).
export default async function Image() {
  // Mascot, same artwork as the favicon.
  const mascot = `data:image/svg+xml;base64,${(await readFile(join(process.cwd(), "app/icon.svg"))).toString("base64")}`
  const rows = [
    ["Shared truck to Bangarpet APMC", "₹17,200"],
    ["Own trip to Bangarpet APMC", "₹16,000"],
    ["Sell at Srinivasapur APMC", "₹13,200"],
  ]
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0F1F17", color: "#FFFFFF", padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 30, color: "#9CC5AE", letterSpacing: 2 }}>TECH4BHARAT · GAVS 2026</div>
            <div style={{ display: "flex", alignItems: "center", marginTop: 24 }}>
              <img src={mascot} alt="" width={84} height={84} style={{ marginRight: 18 }} />
              <div style={{ fontSize: 72, fontWeight: 700, whiteSpace: "nowrap" }}>Mandi Saathi</div>
            </div>
            <div style={{ fontSize: 34, lineHeight: 1.35, marginTop: 24, color: "#E5E7EB" }}>
              One phone call in Kannada. Every way to sell, ranked by money in hand.
            </div>
          </div>
          <div style={{ fontSize: 26, color: "#9CC5AE" }}>Voice advice · SMS · truck pooling for FPOs</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", marginLeft: 48, width: 408, background: "#FFFFFF", color: "#111827", padding: 32, borderRadius: 8 }}>
          <div style={{ fontSize: 22, color: "#6B7280" }}>Tomato · 15 qtl · Srinivaspur</div>
          {rows.map(([label, amount]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E5E7EB", padding: "18px 0", fontSize: 22 }}>
              <div style={{ display: "flex", width: 240 }}>{label}</div>
              <div style={{ display: "flex", fontWeight: 700, color: "#166534" }}>{amount}</div>
            </div>
          ))}
          <div style={{ fontSize: 18, color: "#6B7280", marginTop: 16 }}>In hand, after all costs. Prices of 11 Dec 2026.</div>
        </div>
      </div>
    ),
    { ...size }
  )
}
