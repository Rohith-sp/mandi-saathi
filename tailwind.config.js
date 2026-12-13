/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0F1F17", 2: "#1A2E23", active: "#1F3A2B" },
        "line-dark": "#2B4436",
        primary: { DEFAULT: "#166534", hover: "#14532D", tint: "#ECFDF3" },
        accent: { DEFAULT: "#B45309", tint: "#FEF3C7", ink: "#92400E" },
        surface: "#FFFFFF",
        section: "#F6F8F7",
        line: "#E5E7EB",
        "input-line": "#D1D5DB",
        muted: { DEFAULT: "#374151", 2: "#4B5563" },
        "on-dark": { DEFAULT: "#F9FAFB", muted: "#C9D3CD", faint: "#A7B3AC" },
        // Bento redesign (13 Dec): lime and soft-blue blocks on a grey-green canvas.
        lime: { DEFAULT: "#D9F26B", soft: "#EEF2E5" },
        sky: { DEFAULT: "#DCE4FB", strong: "#8FA8F2" },
        canvas: "#E9ECE6",
        soft: "#F1F3EE",
        "deep": "#14532D",
      },
      fontFamily: {
        heading: ["var(--font-heading)", "system-ui", "sans-serif"],
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        kn: ["var(--font-kn)", "var(--font-body)", "sans-serif"],
      },
      borderRadius: { card: "14px", bento: "28px", shell: "36px" },
      keyframes: {
        "demo-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "none" },
        },
        "demo-press": {
          "0%, 100%": { transform: "none" },
          "50%": { transform: "scale(0.95)" },
        },
      },
      animation: {
        "demo-in": "demo-in 450ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "demo-press": "demo-press 300ms ease-out 1.6s both",
      },
    },
  },
  plugins: [],
}
