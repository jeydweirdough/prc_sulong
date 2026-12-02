import { Blob, C, Sparkle, Svg, type IllustrationProps } from "./parts";

const BARS = [
  { h: 40, fill: C.leaf },
  { h: 62, fill: C.leaf },
  { h: 54, fill: C.green },
  { h: 86, fill: C.green },
  { h: 108, fill: C.deep },
];

/** Slide 2: a progress chart card with rising bars, a trend line and an up-arrow badge. */
export function OnboardingReadinessIllustration({ className }: IllustrationProps) {
  const base = 186;
  return (
    <Svg className={className}>
      <Blob />
      <rect x="70" y="50" width="184" height="156" rx="18" fill={C.deep} fillOpacity="0.12" />
      <rect x="62" y="42" width="184" height="156" rx="18" fill={C.white} />
      <rect x="78" y="58" width="52" height="8" rx="4" fill={C.ink} fillOpacity="0.75" />
      <rect x="78" y="71" width="32" height="6" rx="3" fill={C.greyLight} />
      <line x1="78" y1={base} x2="230" y2={base} stroke={C.greyLight} strokeWidth="2" strokeLinecap="round" />
      {BARS.map((b, i) => (
        <rect key={i} x={84 + i * 29} y={base - b.h} width="19" height={b.h} rx="6" fill={b.fill} />
      ))}
      <polyline
        points="93.5,136 122.5,118 151.5,124 180.5,96 209.5,72"
        fill="none"
        stroke={C.amber}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[
        [93.5, 136],
        [122.5, 118],
        [151.5, 124],
        [180.5, 96],
        [209.5, 72],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4.5" fill={C.white} stroke={C.amber} strokeWidth="3" />
      ))}
      {/* up badge */}
      <circle cx="250" cy="58" r="32" fill={C.white} />
      <circle cx="250" cy="58" r="25" fill={C.amber} />
      <path d="M250 70V46m-10 10l10-10 10 10" fill="none" stroke={C.white} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <Sparkle x={44} y={84} r={10} />
      <Sparkle x={282} y={150} r={8} fill={C.green} />
      <Sparkle x={52} y={196} r={6} fill={C.green} />
      <circle cx="290" cy="108" r="3.5" fill={C.amber} />
      <circle cx="40" cy="140" r="4" fill={C.green} />
    </Svg>
  );
}
