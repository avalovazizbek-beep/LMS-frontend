// Kirish sahifasining kichik vektor qismlari. Katta fon (to'lqinlar, shapka,
// daraxtlar) va darvoza surati — public/login/ dagi rasmlar.

/** Yuqori-chap burchakdagi ko'k yoy */
export function CornerSwoosh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="lg-corner-dark" x1="0" y1="0.2" x2="1" y2="0">
          <stop offset="0" stopColor="#0a45c0" />
          <stop offset="1" stopColor="#1c66ea" />
        </linearGradient>
        <linearGradient id="lg-corner-light" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2f7df0" />
          <stop offset="0.6" stopColor="#3f8ff8" />
          <stop offset="1" stopColor="#86bdfd" />
        </linearGradient>
        <linearGradient id="lg-corner-pale" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#a8cdfb" stopOpacity="0.55" />
          <stop offset="1" stopColor="#c9e0fd" stopOpacity="0.25" />
        </linearGradient>
      </defs>
      <path d="M0 0 H298 C 262 26 205 62 130 84 C 82 97 34 99 0 97 Z" fill="url(#lg-corner-pale)" />
      <path d="M0 0 H220 C 190 22 152 44 110 64 C 72 82 35 92 0 95 Z" fill="url(#lg-corner-light)" />
      <path d="M0 0 H152 C 128 22 100 44 68 60 C 44 72 20 79 0 82 Z" fill="url(#lg-corner-dark)" />
    </svg>
  )
}

export function DotGrid({ cols, rows, className }: { cols: number; rows: number; className?: string }) {
  const gx = 17.5, gy = 17, r = 3
  const w = (cols - 1) * gx + r * 2
  const h = (rows - 1) * gy + r * 2
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={className}>
      {Array.from({ length: rows * cols }, (_, i) => (
        <circle key={i} cx={r + (i % cols) * gx} cy={r + Math.floor(i / cols) * gy} r={r} fill="currentColor" />
      ))}
    </svg>
  )
}

/** Shior ostidagi qo'lda tortilgandek chiziq */
export function SloganUnderline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 18" aria-hidden="true" className={className}>
      <path d="M2 16 C 32 5 76 0 112 2 C 128 3 140 6 148 9 C 138 6.5 126 5 112 4.6 C 76 3.5 34 8 2 16 Z" fill="currentColor" />
    </svg>
  )
}

export function MortarboardIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 38 30" aria-hidden="true" className={className} fill="currentColor">
      <path d="M19 1 L37 9.2 L19 17.4 L1 9.2 Z" />
      <path d="M8.5 14.6 V21.2 C 11.4 24.6 15 26.2 19 26.2 C 23 26.2 26.6 24.6 29.5 21.2 V14.6 L19 19.4 Z" />
      <path d="M33.6 10.8 L35 10.2 V20.2 C 35.8 20.6 36.2 21.3 36.2 22 L35.6 26.4 H33 L32.4 22 C 32.4 21.3 32.8 20.6 33.6 20.2 Z" />
    </svg>
  )
}

export function BriefcaseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 32" aria-hidden="true" className={className}>
      <path d="M12.5 7 V4.6 C 12.5 3 13.7 1.8 15.3 1.8 H20.7 C 22.3 1.8 23.5 3 23.5 4.6 V7" fill="none" stroke="currentColor" strokeWidth="2.8" />
      <path d="M4 6.6 H32 C 33.9 6.6 35.2 7.9 35.2 9.8 V16 C 30 18.6 24.2 20 18 20 C 11.8 20 6 18.6 0.8 16 V9.8 C 0.8 7.9 2.1 6.6 4 6.6 Z" fill="currentColor" />
      <path d="M0.8 18.6 C 6 21 11.8 22.2 18 22.2 C 24.2 22.2 30 21 35.2 18.6 V27.4 C 35.2 29.3 33.9 30.6 32 30.6 H4 C 2.1 30.6 0.8 29.3 0.8 27.4 Z" fill="currentColor" />
      <rect x="15.6" y="17.2" width="4.8" height="5.4" rx="1.3" fill="#ffffff" />
    </svg>
  )
}

export function InfoBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className}>
      <circle cx="10" cy="10" r="10" fill="currentColor" />
      <circle cx="10" cy="5.6" r="1.35" fill="#ffffff" />
      <path d="M10 8.8 V14.6" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  )
}
