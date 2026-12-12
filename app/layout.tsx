import "./globals.css"
import type { Metadata } from "next"
import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"

const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading", display: "swap" })
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" })
const kn = Noto_Sans_Kannada({ subsets: ["kannada"], variable: "--font-kn", display: "swap" })

const SITE_URL = process.env.APP_URL || "https://mandi-saathi-livid.vercel.app"
const DESCRIPTION =
  "A Kannada voice agent that tells small farmers what each selling option leaves in their hand, and pools nearby farmers so shared trucks become reachable."

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Mandi Saathi",
  description: DESCRIPTION,
  openGraph: {
    title: "Mandi Saathi",
    description: DESCRIPTION,
    siteName: "Mandi Saathi",
    type: "website",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: "Mandi Saathi", description: DESCRIPTION },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} ${kn.variable}`}>
      <body>{children}</body>
    </html>
  )
}
