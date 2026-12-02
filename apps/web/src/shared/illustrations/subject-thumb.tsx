import { createElement } from "react";
import {
  Atom,
  BookOpen,
  Calculator,
  Dumbbell,
  FlaskConical,
  Globe2,
  GraduationCap,
  Landmark,
  Languages,
  Leaf,
  Music,
  Palette,
  PenLine,
  Sprout,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * Subject thumbnail: a soft rounded tile that stands in for a photo. The colour comes from a small
 * fixed palette chosen by hashing the name, so the same subject always gets the same tile.
 * Fixed hex lives only inside this illustration; it reads the same in light and dark themes.
 */
const PALETTE = [
  { bg: "#e6f0fd", blob: "#b9d6fa", ink: "#1f63d6" },
  { bg: "#fef3c7", blob: "#fde68a", ink: "#a16207" },
  { bg: "#e0f2fe", blob: "#bae6fd", ink: "#0369a1" },
  { bg: "#ffe4e6", blob: "#fecdd3", ink: "#be123c" },
  { bg: "#ede9fe", blob: "#ddd6fe", ink: "#6d28d9" },
  { bg: "#ccfbf1", blob: "#99f6e4", ink: "#0f766e" },
] as const;

const ICONS: [RegExp, LucideIcon][] = [
  [/general education|gen\.? ?ed/i, BookOpen],
  [/professional education|prof\.? ?ed|curriculum|teaching|assessment/i, GraduationCap],
  [/english|literature|communication|reading/i, PenLine],
  [/filipino|panitikan|wika|language/i, Languages],
  [/math|algebra|geometry|statistic|calculus/i, Calculator],
  [/physics|atom/i, Atom],
  [/chem|science|biology|\bsci\b/i, FlaskConical],
  [/social|history|economics|civics|government/i, Landmark],
  [/geograph/i, Globe2],
  [/mapeh|music/i, Music],
  [/arts?\b/i, Palette],
  [/physical education|health|\bpe\b/i, Dumbbell],
  [/agri|farm/i, Sprout],
  [/home economics|tle|technology|livelihood|industrial/i, Wrench],
  [/values|environment/i, Leaf],
];

/** Stable 32-bit hash (FNV-1a) of a string. */
export function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function subjectIcon(name: string): LucideIcon | null {
  return ICONS.find(([re]) => re.test(name))?.[1] ?? null;
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

const SIZE = {
  sm: "size-11 rounded-[10px]",
  md: "size-14 rounded-[var(--radius-control)]",
  lg: "size-[72px] rounded-[14px]",
  /** Fills its box: give it a width and aspect ratio with className. */
  fill: "w-full rounded-[var(--radius-control)]",
} as const;

const ICON_SIZE = { sm: "size-5", md: "size-6", lg: "size-8", fill: "size-[34%]" } as const;

export function SubjectThumb({
  name,
  size = "md",
  icon,
  className,
}: {
  name: string;
  size?: keyof typeof SIZE;
  /** Overrides the icon picked from the name. Pass `null` to force initials. */
  icon?: LucideIcon | null;
  className?: string;
}) {
  const h = hashName(name);
  const c = PALETTE[h % PALETTE.length];
  const Icon = icon === undefined ? subjectIcon(name) : icon;
  // Two soft blobs whose placement also comes from the hash, so tiles of the same colour still differ.
  const bx = 20 + ((h >>> 4) % 60);
  const by = 15 + ((h >>> 9) % 25);
  const sx = 70 - ((h >>> 13) % 50);
  return (
    <span aria-hidden className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden", SIZE[size], className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <rect width="100" height="100" fill={c.bg} />
        <circle cx={bx} cy={100 + by - 30} r="38" fill={c.blob} />
        <circle cx={sx + 20} cy={by - 8} r="20" fill={c.blob} opacity="0.7" />
        <circle cx={sx} cy={62} r="3.5" fill={c.ink} opacity="0.18" />
        {Icon ? null : (
          <text
            x="50"
            y="50"
            dominantBaseline="central"
            textAnchor="middle"
            fontFamily="Poppins, system-ui, sans-serif"
            fontWeight="600"
            fontSize="32"
            fill={c.ink}
          >
            {initials(name)}
          </text>
        )}
      </svg>
      {Icon ? createElement(Icon, { className: cn("relative", ICON_SIZE[size]), style: { color: c.ink }, strokeWidth: 1.9 }) : null}
    </span>
  );
}
