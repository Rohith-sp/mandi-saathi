import "./globals.css"
import type { Metadata } from "next"
import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"

const heading = Space_Grotesk({ subsets: ["latin"], variable: "--font-heading", display: "swap" })
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" })
const kn = Noto_Sans_Kannada({ subsets: ["kannada"], variable: "--font-kn", display: "swap" })

export const metadata: Metadata = {
  title: "Mandi Saathi",
  description: "Voice agent for small farmers",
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
