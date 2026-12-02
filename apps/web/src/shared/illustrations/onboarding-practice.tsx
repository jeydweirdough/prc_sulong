import { Blob, C, CheckBadge, Sparkle, Svg, type IllustrationProps } from "./parts";

const ROWS = [0, 1, 2, 3, 4];
const PICK = [1, 3, 0, 2, 1];

/** Slide 1: an answer sheet with shaded ovals, a pencil and a check badge. */
export function OnboardingPracticeIllustration({ className }: IllustrationProps) {
  return (
    <Svg className={className}>
      <Blob />
      {/* sheet shadow + sheet */}
      <rect x="100" y="44" width="128" height="166" rx="14" fill={C.deep} fillOpacity="0.12" />
      <rect x="92" y="36" width="128" height="166" rx="14" fill={C.white} />
      <rect x="108" y="52" width="58" height="9" rx="4.5" fill={C.green} />
      <rect x="108" y="66" width="38" height="6" rx="3" fill={C.greyLight} />
      {ROWS.map((r) => (
        <g key={r}>
          <rect x="108" y={88 + r * 21} width="10" height="6" rx="3" fill={C.grey} />
          {[0, 1, 2, 3].map((k) =>
            k === PICK[r] ? (
              <ellipse key={k} cx={134 + k * 19} cy={91 + r * 21} rx="7" ry="5.5" fill={C.deep} />
            ) : (
              <ellipse key={k} cx={134 + k * 19} cy={91 + r * 21} rx="6.2" ry="4.7" fill="none" stroke={C.grey} strokeWidth="1.8" />
            ),
          )}
        </g>
      ))}
      {/* pencil */}
      <g transform="rotate(-38 70 150)">
        <rect x="34" y="143" width="76" height="15" rx="3" fill={C.amber} />
        <rect x="34" y="143" width="76" height="5" rx="2.5" fill="#fbbf24" />
        <rect x="24" y="143" width="12" height="15" rx="3" fill={C.grey} />
        <path d="M110 143l20 7.5-20 7.5z" fill={C.amberSoft} />
        <path d="M124 147.8l6 2.2-6 2.2z" fill={C.ink} />
      </g>
      <CheckBadge cx={222} cy={176} r={28} ring={C.white} />
      <Sparkle x={60} y={62} r={10} />
      <Sparkle x={262} y={70} r={8} fill={C.green} />
      <Sparkle x={250} y={42} r={5} />
      <Sparkle x={70} y={206} r={6} fill={C.green} />
      <circle cx="278" cy="128" r="4" fill={C.amber} />
      <circle cx="46" cy="118" r="3" fill={C.green} />
    </Svg>
  );
}
