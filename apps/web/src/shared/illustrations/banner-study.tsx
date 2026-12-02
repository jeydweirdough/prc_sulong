import { cn } from "@/shared/lib/utils";

/**
 * Flat illustrations drawn for the green banner (bg-board). Light shapes on green, fixed hex only here.
 * Decorative: always aria-hidden, the banner text carries the meaning.
 */

function Sparkle({ x, y, s = 1, fill = "#fef08a" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0-6C.8-1.8 1.8-.8 6 0 1.8.8.8 1.8 0 6-.8 1.8-1.8.8-6 0-1.8-.8-.8-1.8 0-6Z"
      fill={fill}
    />
  );
}

/** Open book, pencil and a tick badge: "your next study step". */
export function BannerStudy({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 160 140" fill="none" className={cn("h-auto w-full", className)}>
      <circle cx="96" cy="80" r="58" fill="#3d8ef0" opacity="0.45" />
      <circle cx="128" cy="30" r="14" fill="#3d8ef0" opacity="0.35" />
      <ellipse cx="86" cy="124" rx="56" ry="7" fill="#1546b0" opacity="0.35" />
      {/* book */}
      <path d="M30 60c18-9 36-9 56 2v60c-20-10-38-10-56-2V60Z" fill="#ffffff" />
      <path d="M86 62c20-11 38-11 56-2v60c-18-8-36-8-56 2V62Z" fill="#eef5fe" />
      <path d="M86 62v60" stroke="#b9d6fa" strokeWidth="2" />
      <path d="M40 74c12-4 24-4 36 1M40 86c12-4 24-4 36 1M40 98c12-4 24-4 36 1" stroke="#9cc4f7" strokeWidth="3" strokeLinecap="round" />
      <path d="M96 75c12-5 24-5 36-1M96 87c12-5 24-5 36-1" stroke="#9cc4f7" strokeWidth="3" strokeLinecap="round" />
      {/* pencil */}
      <g transform="rotate(-38 118 52)">
        <rect x="94" y="46" width="40" height="12" rx="2" fill="#fbbf24" />
        <rect x="88" y="46" width="8" height="12" rx="2" fill="#fb7185" />
        <path d="M134 46l13 6-13 6V46Z" fill="#fde68a" />
        <path d="M143 50.2l4 1.8-4 1.8v-3.6Z" fill="#334155" />
        <path d="M96 52h38" stroke="#f59e0b" strokeWidth="1.5" />
      </g>
      {/* tick badge */}
      <circle cx="40" cy="36" r="17" fill="#ffffff" />
      <path d="M32 36.5l5.5 5.5L49 30.5" stroke="#1f63d6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <Sparkle x={70} y={22} />
      <Sparkle x={150} y={70} s={0.8} />
      <Sparkle x={18} y={66} s={0.7} fill="#ffffff" />
    </svg>
  );
}

/** A stopwatch over an answer sheet: "an exam is running". */
export function BannerClock({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 160 140" fill="none" className={cn("h-auto w-full", className)}>
      <circle cx="92" cy="76" r="58" fill="#3d8ef0" opacity="0.45" />
      <ellipse cx="88" cy="126" rx="54" ry="7" fill="#1546b0" opacity="0.35" />
      {/* answer sheet */}
      <rect x="30" y="38" width="62" height="80" rx="6" fill="#eef5fe" transform="rotate(-8 61 78)" />
      <g transform="rotate(-8 61 78)">
        {[54, 70, 86, 102].map((y, i) => (
          <g key={y}>
            <circle cx="44" cy={y} r="4.5" fill={i < 2 ? "#1f63d6" : "none"} stroke="#1f63d6" strokeWidth="2" />
            <path d={`M54 ${y}h28`} stroke="#9cc4f7" strokeWidth="3" strokeLinecap="round" />
          </g>
        ))}
      </g>
      {/* stopwatch */}
      <rect x="104" y="28" width="16" height="9" rx="3" fill="#ffffff" />
      <path d="M134 44l6-6" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="112" cy="76" r="36" fill="#ffffff" />
      <circle cx="112" cy="76" r="28" fill="#eef5fe" stroke="#b9d6fa" strokeWidth="4" />
      <path d="M112 76V58" stroke="#1f63d6" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M112 76l12 8" stroke="#1f63d6" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M112 50.5A25.5 25.5 0 0 1 137.5 76H112V50.5Z" fill="#3d8ef0" opacity="0.35" />
      <circle cx="112" cy="76" r="4" fill="#1f63d6" />
      <Sparkle x={150} y={104} s={0.8} />
      <Sparkle x={22} y={30} s={0.8} />
    </svg>
  );
}

/** A results sheet with a ribbon: "your exam was submitted". */
export function BannerResults({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 160 140" fill="none" className={cn("h-auto w-full", className)}>
      <circle cx="92" cy="76" r="58" fill="#3d8ef0" opacity="0.45" />
      <ellipse cx="88" cy="126" rx="54" ry="7" fill="#1546b0" opacity="0.35" />
      <rect x="44" y="30" width="72" height="90" rx="7" fill="#ffffff" />
      <path d="M58 52h44M58 66h44M58 80h30" stroke="#9cc4f7" strokeWidth="4" strokeLinecap="round" />
      <path d="M58 98l8 8 16-16" stroke="#1f63d6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="122" cy="40" r="18" fill="#fbbf24" />
      <circle cx="122" cy="40" r="11" fill="#fde68a" />
      <path d="M112 54l-6 22 10-6 6 10 4-24" fill="#fb7185" />
      <Sparkle x={30} y={44} />
      <Sparkle x={148} y={92} s={0.8} fill="#ffffff" />
    </svg>
  );
}
