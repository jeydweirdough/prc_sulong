import { Blob, C, CheckBadge, Sparkle, Svg, type IllustrationProps } from "./parts";

/** Welcome: a stack of review books under a graduation cap, with a check badge. */
export function OnboardingWelcomeIllustration({ className }: IllustrationProps) {
  return (
    <Svg className={className}>
      <Blob />
      {/* bottom book */}
      <rect x="78" y="168" width="168" height="34" rx="8" fill={C.deep} />
      <rect x="92" y="176" width="146" height="18" rx="4" fill={C.white} />
      <rect x="92" y="180" width="146" height="2" fill={C.greyLight} />
      <rect x="92" y="186" width="146" height="2" fill={C.greyLight} />
      <rect x="100" y="168" width="10" height="34" fill={C.amber} />
      {/* middle book */}
      <rect x="92" y="134" width="150" height="34" rx="8" fill={C.green} />
      <rect x="92" y="142" width="136" height="18" rx="4" fill={C.white} />
      <rect x="92" y="146" width="136" height="2" fill={C.greyLight} />
      <rect x="92" y="152" width="136" height="2" fill={C.greyLight} />
      <rect x="206" y="134" width="10" height="34" fill={C.deep} fillOpacity="0.5" />
      {/* top book */}
      <rect x="84" y="104" width="138" height="30" rx="8" fill={C.amber} />
      <rect x="96" y="111" width="126" height="16" rx="4" fill={C.white} />
      <rect x="96" y="115" width="126" height="2" fill={C.greyLight} />
      <rect x="96" y="120" width="126" height="2" fill={C.greyLight} />
      {/* graduation cap */}
      <path d="M126 86v14c0 6 14 10 28 10s28-4 28-10V86z" fill={C.darker} />
      <path d="M154 54l54 22-54 22-54-22z" fill={C.deep} />
      <path d="M154 76l42 0" stroke={C.amber} strokeWidth="3" strokeLinecap="round" />
      <path d="M196 76v24" stroke={C.amber} strokeWidth="3" strokeLinecap="round" />
      <circle cx="196" cy="103" r="5" fill={C.amber} />
      <circle cx="154" cy="76" r="4" fill={C.amber} />
      <CheckBadge cx={238} cy={78} r={24} ring={C.white} />
      <Sparkle x={68} y={64} r={11} />
      <Sparkle x={272} y={140} r={7} fill={C.green} />
      <Sparkle x={58} y={150} r={7} fill={C.green} />
      <Sparkle x={200} y={30} r={6} />
      <circle cx="104" cy="40" r="3.5" fill={C.green} />
      <circle cx="282" cy="186" r="3.5" fill={C.amber} />
    </Svg>
  );
}
