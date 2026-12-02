import type { ExamMode } from "@sulong/contracts";
import { cn } from "@/shared/lib/utils";

/**
 * One flat illustration per exam mode, on its own soft tile. Fixed hex only inside the SVG.
 * Decorative (aria-hidden): the mode card's text names the mode.
 */
function Tile({ bg, blob, children, className }: { bg: string; blob: string; children: React.ReactNode; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" fill="none" preserveAspectRatio="xMidYMid slice" className={cn("block size-full", className)}>
      <rect width="120" height="120" fill={bg} />
      <circle cx="96" cy="22" r="26" fill={blob} />
      <circle cx="18" cy="104" r="30" fill={blob} />
      {children}
    </svg>
  );
}

function Practice() {
  return (
    <Tile bg="#e6f0fd" blob="#b9d6fa">
      <ellipse cx="60" cy="100" rx="38" ry="5" fill="#9cc4f7" />
      <path d="M22 46c13-7 26-7 38 2v48c-12-8-25-8-38-2V46Z" fill="#ffffff" />
      <path d="M60 48c12-9 25-9 38-2v48c-13-6-26-6-38 2V48Z" fill="#eef5fe" />
      <path d="M60 48v48" stroke="#9cc4f7" strokeWidth="2" />
      <path d="M30 58c8-3 15-3 22 1M30 68c8-3 15-3 22 1M30 78c8-3 15-3 22 1" stroke="#3d8ef0" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M68 59c8-4 15-4 22-1M68 69c8-4 15-4 22-1" stroke="#3d8ef0" strokeWidth="2.5" strokeLinecap="round" />
      <g transform="rotate(-40 84 38)">
        <rect x="68" y="33" width="28" height="9" rx="2" fill="#fbbf24" />
        <rect x="64" y="33" width="6" height="9" rx="2" fill="#fb7185" />
        <path d="M96 33l9 4.5-9 4.5v-9Z" fill="#fde68a" />
      </g>
    </Tile>
  );
}

function Challenge() {
  return (
    <Tile bg="#fef3c7" blob="#fde68a">
      <ellipse cx="60" cy="104" rx="34" ry="5" fill="#fcd34d" />
      <rect x="53" y="16" width="14" height="8" rx="3" fill="#b45309" />
      <path d="M86 30l5-5" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
      <circle cx="60" cy="62" r="36" fill="#ffffff" />
      <circle cx="60" cy="62" r="28" fill="#fffbeb" stroke="#fcd34d" strokeWidth="4" />
      <path d="M64 40L50 66h11l-5 20 16-28H61l3-18Z" fill="#f59e0b" stroke="#b45309" strokeWidth="2" strokeLinejoin="round" />
    </Tile>
  );
}

function MockBoard() {
  return (
    <Tile bg="#e0f2fe" blob="#bae6fd">
      <ellipse cx="58" cy="106" rx="36" ry="5" fill="#7dd3fc" />
      <rect x="26" y="20" width="62" height="82" rx="6" fill="#ffffff" />
      <path d="M36 32h30" stroke="#0369a1" strokeWidth="4" strokeLinecap="round" />
      {[48, 62, 76, 90].map((y, i) => (
        <g key={y}>
          {[40, 52, 64, 76].map((x, j) => (
            <circle key={x} cx={x} cy={y} r="4" fill={j === (i * 3) % 4 ? "#0369a1" : "none"} stroke="#0369a1" strokeWidth="1.8" />
          ))}
        </g>
      ))}
      <path d="M86 78l-6 26 9-5 7 8 2-26" fill="#fb7185" />
      <circle cx="90" cy="74" r="14" fill="#fbbf24" />
      <circle cx="90" cy="74" r="8" fill="#fde68a" />
    </Tile>
  );
}

function Review() {
  return (
    <Tile bg="#ede9fe" blob="#ddd6fe">
      <ellipse cx="60" cy="104" rx="36" ry="5" fill="#c4b5fd" />
      <rect x="40" y="28" width="52" height="64" rx="6" fill="#ddd6fe" transform="rotate(10 66 60)" />
      <rect x="28" y="30" width="52" height="64" rx="6" fill="#ffffff" />
      <path d="M38 44h32M38 56h24" stroke="#a78bfa" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M40 78l6 6 12-12" stroke="#6d28d9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M94 70a16 16 0 1 1-6-12" stroke="#6d28d9" strokeWidth="4" strokeLinecap="round" />
      <path d="M90 50l-1 9 9-1" stroke="#6d28d9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </Tile>
  );
}

const ART: Record<ExamMode, () => React.ReactElement> = {
  practice: Practice,
  challenge: Challenge,
  mock_board: MockBoard,
  review: Review,
};

export function BannerMode({ mode, className }: { mode: ExamMode; className?: string }) {
  const Art = ART[mode];
  return (
    <span aria-hidden className={cn("block overflow-hidden", className)}>
      <Art />
    </span>
  );
}

/** A download tray with a phone, for the Offline Library row. */
export function BannerOffline({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("block overflow-hidden", className)}>
      <Tile bg="#ccfbf1" blob="#99f6e4">
        <rect x="38" y="18" width="44" height="78" rx="8" fill="#ffffff" stroke="#0f766e" strokeWidth="3" />
        <path d="M60 36v28M48 54l12 12 12-12" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M48 78h24" stroke="#5eead4" strokeWidth="4" strokeLinecap="round" />
      </Tile>
    </span>
  );
}
