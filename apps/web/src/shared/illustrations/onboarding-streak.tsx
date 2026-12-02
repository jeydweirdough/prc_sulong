import { Blob, C, Sparkle, Svg, type IllustrationProps } from "./parts";

const DAYS = [0, 1, 2, 3, 4];

/** Slide 3: a trophy over a row of checked-off days, with confetti. */
export function OnboardingStreakIllustration({ className }: IllustrationProps) {
  return (
    <Svg className={className}>
      <Blob />
      {/* streak strip */}
      <rect x="64" y="170" width="192" height="44" rx="22" fill={C.white} />
      {DAYS.map((d) => (
        <g key={d}>
          <circle cx={88 + d * 36} cy="192" r="12" fill={d < 4 ? C.green : C.greyLight} />
          {d < 4 ? (
            <path
              d={`M${82 + d * 36} 192.5l4 4 8-8.5`}
              fill="none"
              stroke={C.white}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <circle cx={88 + d * 36} cy="192" r="4" fill={C.grey} />
          )}
        </g>
      ))}
      {/* trophy */}
      <path d="M126 58c-26 0-30 40 4 46" fill="none" stroke={C.amber} strokeWidth="9" strokeLinecap="round" />
      <path d="M194 58c26 0 30 40-4 46" fill="none" stroke={C.amber} strokeWidth="9" strokeLinecap="round" />
      <path d="M120 42h80v32c0 26-18 44-40 44s-40-18-40-44z" fill={C.amber} />
      <path d="M120 42h22v32c0 20 8 34 20 41-24 1-42-17-42-41z" fill="#fbbf24" />
      <rect x="152" y="116" width="16" height="20" fill="#d97706" />
      <rect x="132" y="134" width="56" height="14" rx="5" fill={C.deep} />
      <rect x="140" y="148" width="40" height="10" rx="3" fill={C.darker} />
      <path d="M160 58l5.3 10.8 11.9 1.7-8.6 8.4 2 11.8L160 85.1l-10.6 5.6 2-11.8-8.6-8.4 11.9-1.7z" fill={C.white} />
      <Sparkle x={86} y={56} r={11} fill={C.green} />
      <Sparkle x={240} y={34} r={8} />
      <Sparkle x={256} y={126} r={7} fill={C.green} />
      <Sparkle x={62} y={132} r={6} />
      <rect x="226" y="88" width="8" height="8" rx="2" fill={C.green} transform="rotate(25 230 92)" />
      <rect x="92" y="98" width="7" height="7" rx="2" fill={C.amber} transform="rotate(-20 95 101)" />
      <circle cx="280" cy="80" r="3.5" fill={C.amber} />
      <circle cx="44" cy="94" r="3.5" fill={C.green} />
    </Svg>
  );
}
