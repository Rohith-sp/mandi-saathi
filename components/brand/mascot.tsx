// "Saathi", the Mandi Saathi mascot: a round sprout with a call headset.
// Original artwork for this project (13 Dec 2026). Decorative by default.
export function Mascot({ size = 160, className = "", title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {/* shadow */}
      <ellipse cx="100" cy="186" rx="52" ry="8" fill="#0F1F17" opacity="0.12" />
      {/* sprout leaves */}
      <path d="M100 52c-4-22 8-38 34-40 0 24-14 38-34 40z" fill="#D9F26B" stroke="#14532D" strokeWidth="4" strokeLinejoin="round" />
      <path d="M100 52c2-18-8-30-28-32-1 19 10 30 28 32z" fill="#B8D94A" stroke="#14532D" strokeWidth="4" strokeLinejoin="round" />
      <path d="M100 58V40" stroke="#14532D" strokeWidth="4" strokeLinecap="round" />
      {/* body */}
      <path d="M100 52c42 0 68 30 68 70 0 36-28 58-68 58s-68-22-68-58c0-40 26-70 68-70z" fill="#166534" stroke="#14532D" strokeWidth="4" />
      {/* belly */}
      <path d="M64 140c8 18 22 26 36 26s28-8 36-26c-10 6-22 9-36 9s-26-3-36-9z" fill="#1F7A44" />
      {/* cheeks */}
      <circle cx="66" cy="126" r="9" fill="#F59E8B" opacity="0.55" />
      <circle cx="134" cy="126" r="9" fill="#F59E8B" opacity="0.55" />
      {/* eyes */}
      <ellipse cx="80" cy="108" rx="11" ry="13" fill="#FFFFFF" />
      <ellipse cx="120" cy="108" rx="11" ry="13" fill="#FFFFFF" />
      <circle cx="82" cy="111" r="6" fill="#0F1F17" />
      <circle cx="122" cy="111" r="6" fill="#0F1F17" />
      <circle cx="84" cy="108" r="2" fill="#FFFFFF" />
      <circle cx="124" cy="108" r="2" fill="#FFFFFF" />
      {/* smile */}
      <path d="M86 130c8 9 20 9 28 0" fill="none" stroke="#0F1F17" strokeWidth="4" strokeLinecap="round" />
      {/* headset */}
      <path d="M40 112c0-38 26-62 60-62s60 24 60 62" fill="none" stroke="#8FA8F2" strokeWidth="7" strokeLinecap="round" />
      <rect x="28" y="104" width="18" height="30" rx="8" fill="#8FA8F2" stroke="#0F1F17" strokeWidth="4" />
      <rect x="154" y="104" width="18" height="30" rx="8" fill="#8FA8F2" stroke="#0F1F17" strokeWidth="4" />
      <path d="M40 132c4 16 18 22 34 20" fill="none" stroke="#8FA8F2" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="78" cy="152" r="6" fill="#D9F26B" stroke="#0F1F17" strokeWidth="3" />
    </svg>
  )
}

/** Small mark for 16–32 px: the face only, no headset arm. */
export function MascotMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d="M32 16c-1-8 3-13 12-14 0 9-5 13-12 14z" fill="#D9F26B" stroke="#14532D" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 16c1-6-3-10-10-11 0 7 4 10 10 11z" fill="#B8D94A" stroke="#14532D" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M32 16c15 0 25 11 25 25 0 13-10 21-25 21S7 54 7 41c0-14 10-25 25-25z" fill="#166534" />
      <ellipse cx="25" cy="37" rx="4.5" ry="5.5" fill="#FFFFFF" />
      <ellipse cx="39" cy="37" rx="4.5" ry="5.5" fill="#FFFFFF" />
      <circle cx="26" cy="38.5" r="2.6" fill="#0F1F17" />
      <circle cx="40" cy="38.5" r="2.6" fill="#0F1F17" />
      <path d="M27 46c3 3.5 7 3.5 10 0" fill="none" stroke="#D9F26B" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}
