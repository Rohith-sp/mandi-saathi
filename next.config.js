/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
]

const nextConfig = {
  reactStrictMode: true,
  // Dev only: let the page work when opened through a Cloudflare quick tunnel
  // (used to test Bolna against a local server). No effect in production.
  allowedDevOrigins: ["*.trycloudflare.com"],
  // Keep visited dashboard pages in the client router cache for 30 s so switching
  // tabs back and forth does not wait on a server round trip (servers are in Seoul,
  // ~300 ms from India). Mutations call router.refresh(), which clears this cache.
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

module.exports = nextConfig
