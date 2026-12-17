// Kirish sahifasining bezak qismlari (faqat SVG, hech qanday tashqi rasm
// yuklanmaydi): yuqori-chap ko'k burchak, pastki to'lqinlar, nuqtali to'r va
// o'ng tomondagi bitiruv shapkasi + kitoblar.

export function TopCornerSwoosh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 130" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="lg-corner-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <path d="M0 0 H320 C 240 8 165 38 105 78 C 66 104 30 122 0 130 Z" fill="#93c5fd" opacity="0.55" />
      <path d="M0 0 H250 C 185 10 130 34 82 66 C 52 86 24 100 0 106 Z" fill="url(#lg-corner-a)" />
    </svg>
  )
}

/** Fon bo'ylab o'tuvchi och oq yoylar */
export function BackgroundArcs({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <path d="M380 0 C 620 170 980 140 1440 40" fill="none" stroke="white" strokeWidth="70" opacity="0.18" />
      <path d="M900 900 C 1000 560 1180 330 1440 250" fill="none" stroke="white" strokeWidth="90" opacity="0.16" />
      <path d="M1040 900 C 1110 620 1250 440 1440 380" fill="none" stroke="white" strokeWidth="2" opacity="0.6" />
    </svg>
  )
}

/** Pastki ko'k to'lqinlar — eng pastki to'q qatlam footer matni ostida turadi */
export function BottomWaves({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1440 240" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="lg-wave-band" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1e40af" />
          <stop offset="0.6" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id="lg-wave-mid" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <path d="M0 150 C 380 120 760 170 1080 112 C 1250 82 1360 42 1440 12 L1440 240 L0 240 Z" fill="url(#lg-wave-mid)" opacity="0.45" />
      <path d="M0 176 C 400 160 800 196 1100 150 C 1265 125 1372 86 1440 60 L1440 240 L0 240 Z" fill="url(#lg-wave-band)" />
      <path d="M0 162 C 400 140 790 182 1092 134 C 1258 108 1368 70 1440 40" fill="none" stroke="white" strokeWidth="2.5" opacity="0.75" />
    </svg>
  )
}

export function DotGrid({ className, cols = 4, rows = 3 }: { className?: string; cols?: number; rows?: number }) {
  const gap = 15
  return (
    <svg width={cols * gap} height={rows * gap} viewBox={`0 0 ${cols * gap} ${rows * gap}`} aria-hidden="true" className={className}>
      {Array.from({ length: rows * cols }, (_, i) => (
        <circle key={i} cx={(i % cols) * gap + gap / 2} cy={Math.floor(i / cols) * gap + gap / 2} r="2.6" fill="currentColor" />
      ))}
    </svg>
  )
}

/** Shiorning ostidagi qo'lda chizilgandek chiziq */
export function SloganUnderline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 20" aria-hidden="true" className={className}>
      <path d="M4 15 C 60 4 140 2 216 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/** Ikki kitob ustidagi bitiruv shapkasi (oltin popukli) */
export function GradCapBooks({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 330" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="lg-cap-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34509f" />
          <stop offset="0.55" stopColor="#1f3477" />
          <stop offset="1" stopColor="#111f4f" />
        </linearGradient>
        <linearGradient id="lg-cap-skull" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0f1c49" />
          <stop offset="0.5" stopColor="#22377a" />
          <stop offset="1" stopColor="#0e1a44" />
        </linearGradient>
        <linearGradient id="lg-book" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="lg-pages" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="0.5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id="lg-shadow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#1e3a8a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#1e3a8a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="220" cy="312" rx="210" ry="16" fill="url(#lg-shadow)" />

      {/* Pastki kitob */}
      <rect x="20" y="252" width="390" height="52" rx="10" fill="url(#lg-book)" />
      <rect x="20" y="259" width="360" height="38" rx="4" fill="url(#lg-pages)" />
      <path d="M24 268 H378 M24 277 H378 M24 286 H378" stroke="#cbd5e1" strokeWidth="1.2" />
      <rect x="378" y="252" width="32" height="52" rx="10" fill="#1e40af" />
      <rect x="20" y="252" width="390" height="7" rx="3.5" fill="#60a5fa" opacity="0.6" />

      {/* Ustki kitob */}
      <rect x="44" y="204" width="350" height="50" rx="10" fill="url(#lg-book)" />
      <rect x="44" y="211" width="322" height="36" rx="4" fill="url(#lg-pages)" />
      <path d="M48 220 H364 M48 229 H364 M48 238 H364" stroke="#cbd5e1" strokeWidth="1.2" />
      <rect x="364" y="204" width="30" height="50" rx="10" fill="#1e40af" />
      <rect x="44" y="204" width="350" height="7" rx="3.5" fill="#60a5fa" opacity="0.6" />

      {/* Shapka tagi */}
      <path d="M140 132 L140 188 C 175 216 285 216 320 188 L320 132 Z" fill="url(#lg-cap-skull)" />
      {/* Taxta: qalinligi va ustki yuzasi */}
      <path d="M40 120 L232 158 L424 112 L424 120 L232 168 L40 128 Z" fill="#0b1640" />
      <path d="M40 120 L236 70 L424 112 L232 158 Z" fill="url(#lg-cap-top)" />
      <path d="M70 118 L236 78 L300 92" fill="none" stroke="white" strokeWidth="2" opacity="0.18" />

      {/* Popuk: tugma -> burchak -> osilib turgan oltin popuk */}
      <path d="M234 114 C 300 112 360 112 412 116" fill="none" stroke="url(#lg-gold)" strokeWidth="4" strokeLinecap="round" />
      <path d="M412 116 C 416 150 414 180 412 214" fill="none" stroke="url(#lg-gold)" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="234" cy="114" rx="11" ry="6" fill="url(#lg-gold)" />
      <rect x="404" y="208" width="16" height="14" rx="4" fill="url(#lg-gold)" />
      <path d="M404 220 L398 290 Q412 298 426 290 L420 220 Z" fill="url(#lg-gold)" />
      <path d="M406 226 L403 288 M410 226 L409 291 M414 226 L415 291 M418 226 L421 288" stroke="#92400e" strokeWidth="1" opacity="0.45" />
    </svg>
  )
}
