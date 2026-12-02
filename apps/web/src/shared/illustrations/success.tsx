import { Blob, C, CheckBadge, Sparkle, Svg, type IllustrationProps } from "./parts";

/** Success: a green check in a circle, haloed, with sparkles. */
export function SuccessIllustration({ className }: IllustrationProps) {
  return (
    <Svg className={className}>
      <Blob />
      <circle cx="160" cy="124" r="66" fill={C.green} fillOpacity="0.18" />
      <CheckBadge cx={160} cy={124} r={46} fill={C.deep} ring={C.green} />
      <Sparkle x={74} y={70} r={11} />
      <Sparkle x={250} y={60} r={8} fill={C.green} />
      <Sparkle x={258} y={172} r={10} />
      <Sparkle x={66} y={180} r={7} fill={C.green} />
      <circle cx="226" cy="30" r="4" fill={C.amber} />
      <circle cx="96" cy="214" r="4" fill={C.amber} />
      <circle cx="284" cy="118" r="3.5" fill={C.green} />
      <circle cx="40" cy="124" r="3.5" fill={C.green} />
    </Svg>
  );
}
