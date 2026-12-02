/**
 * Building blocks for the flat Sulong illustrations: brand palette (the logo's blue + sun), the soft blob that sits
 * behind each drawing, and the four-point sparkle. Illustrations are decorative (aria-hidden);
 * fixed brand hex is allowed inside them. The blob uses the token so it follows dark mode.
 */
export const C = {
  // v5: the logo's glossy blue carries the drawings, the sun orange accents them.
  green: "#3d8ef0", // main fill (name kept so every illustration follows)
  deep: "#1f63d6",
  darker: "#1546b0",
  mint: "#e6f0fd",
  leaf: "#b9d6fa",
  amber: "#f3a24a",
  amberSoft: "#fdebd9",
  grey: "#cfd6dc",
  greyLight: "#e7ebef",
  ink: "#3b4650",
  white: "#ffffff",
} as const;

export type IllustrationProps = { className?: string };

/** A big rounded organic blob, centred in a 320 x 240 viewBox. */
export function Blob({
  fill = "var(--primary-soft)",
  opacity = 1,
}: {
  fill?: string;
  opacity?: number;
}) {
  return (
    <path
      fill={fill}
      fillOpacity={opacity}
      d="M163 18c46-2 92 16 117 50s27 82 5 114-62 50-108 52-96-6-127-36S6 118 22 82 70 22 106 19c20-2 38 0 57-1z"
    />
  );
}

/** Four-point sparkle centred on (x, y). */
export function Sparkle({
  x,
  y,
  r = 8,
  fill = C.amber,
}: {
  x: number;
  y: number;
  r?: number;
  fill?: string;
}) {
  const k = r * 0.22;
  return (
    <path
      fill={fill}
      d={`M${x} ${y - r}C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y}C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r}C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y}C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r}Z`}
    />
  );
}

/** Shared <svg> wrapper: decorative, scales to its box. */
export function Svg({
  className,
  children,
  viewBox = "0 0 320 240",
}: IllustrationProps & { children: React.ReactNode; viewBox?: string }) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      aria-hidden
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/** A filled check badge: circle with a white tick. */
export function CheckBadge({
  cx,
  cy,
  r,
  fill = C.green,
  ring,
}: {
  cx: number;
  cy: number;
  r: number;
  fill?: string;
  ring?: string;
}) {
  const s = r / 30;
  return (
    <g>
      {ring ? <circle cx={cx} cy={cy} r={r + 8 * s} fill={ring} /> : null}
      <circle cx={cx} cy={cy} r={r} fill={fill} />
      <path
        d={`M${cx - 12 * s} ${cy + 1 * s}l${8 * s} ${8 * s} ${16 * s} -${17 * s}`}
        fill="none"
        stroke={C.white}
        strokeWidth={6 * s}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}
