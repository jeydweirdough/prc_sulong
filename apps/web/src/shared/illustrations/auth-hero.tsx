import { Blob, C, CheckBadge, Sparkle, Svg, type IllustrationProps } from "./parts";

/** Sign In / Sign Up hero: an open review book with a pencil and a check badge, on a green-tinted blob. */
export function AuthHeroIllustration({ className }: IllustrationProps) {
  return (
    <Svg className={className}>
      <Blob fill={C.green} opacity={0.16} />
      {/* book cover */}
      <path d="M54 92c36-8 72-6 106 10 34-16 70-18 106-10v100c-36-8-72-6-106 10-34-16-70-18-106-10z" fill={C.deep} />
      {/* pages */}
      <path d="M62 84c32-6 64-3 94 12v98c-30-15-62-18-94-12z" fill={C.white} />
      <path d="M258 84c-32-6-64-3-94 12v98c30-15 62-18 94-12z" fill={C.white} />
      <path d="M160 98v100" stroke={C.greyLight} strokeWidth="3" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <path d={`M76 ${106 + i * 15}c22-3 44-1 64 7`} stroke={i === 0 ? C.green : C.greyLight} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d={`M180 ${113 + i * 15}c20-8 42-10 64-7`} stroke={i === 2 ? C.amber : C.greyLight} strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      ))}
      {/* pencil */}
      <g transform="rotate(32 236 84)">
        <rect x="196" y="78" width="70" height="13" rx="3" fill={C.amber} />
        <rect x="186" y="78" width="12" height="13" rx="3" fill={C.grey} />
        <path d="M266 78l17 6.5-17 6.5z" fill={C.amberSoft} />
        <path d="M278 82.6l5 1.9-5 1.9z" fill={C.ink} />
      </g>
      <CheckBadge cx={88} cy={66} r={22} ring={C.white} />
      <Sparkle x={150} y={44} r={10} />
      <Sparkle x={282} y={150} r={7} fill={C.green} />
      <Sparkle x={36} y={150} r={6} />
      <circle cx="220" cy="36" r="4" fill={C.green} />
      <circle cx="40" cy="108" r="3" fill={C.amber} />
    </Svg>
  );
}
