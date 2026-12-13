import "./globals.css"
import type { Metadata } from "next"
import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"
import { getDict } from "@/lib/i18n"
import { getLang } from "@/lib/i18n/server"

const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading", display: "swap" })
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" })
const kn = Noto_Sans_Kannada({ subsets: ["kannada"], variable: "--font-kn", display: "swap", preload: false })

const SITE_URL = process.env.APP_URL || "https://mandi-saathi-livid.vercel.app"
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang()
  const description = getDict(lang).meta.description
  return {
    metadataBase: new URL(SITE_URL),
    title: "Mandi Saathi",
    description,
    openGraph: {
      title: "Mandi Saathi",
      description,
      siteName: "Mandi Saathi",
      type: "website",
      locale: lang === "kn" ? "kn_IN" : "en_IN",
    },
    twitter: { card: "summary_large_image", title: "Mandi Saathi", description },
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const lang = await getLang()
  // In Kannada mode put Noto Sans Kannada first in the heading and body stacks;
  // Latin characters fall through to Space Grotesk / Inter.
  const fontOverride: React.CSSProperties | undefined =
    lang === "kn"
      ? ({
          "--font-heading": `${kn.style.fontFamily}, ${heading.style.fontFamily}`,
          "--font-body": `${kn.style.fontFamily}, ${body.style.fontFamily}`,
        } as React.CSSProperties)
      : undefined
  return (
    <html lang={lang} style={fontOverride} className={`${heading.variable} ${body.variable} ${kn.variable}`}>
      <body>{children}</body>
    </html>
  )
}
