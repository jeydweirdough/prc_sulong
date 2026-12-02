import { cn } from "@/shared/lib/utils";

export type MarkKind = "tick" | "cross" | "part";

const PATHS: Record<MarkKind, string> = {
  // Drawn by hand: slightly uneven strokes, round caps and joins, one shared 18 px box.
  tick: "M3.2 9.6c1.4 1.3 2.7 2.8 3.8 4.6C9 10 11.6 6.6 14.9 3.6",
  cross: "M4 4.2c3.4 3 6.6 6.4 10 9.8M14.2 4c-3.3 3.3-6.8 6.7-10.3 10.2",
  part: "M3.6 9.3c3.6-.3 7.2-.2 10.8.1",
};

/**
 * The mark: an authored SVG stroke (tick, cross or part-mark), never an icon-font glyph.
 * `struck` thickens the stroke and colours it in the state's ink; unstruck it rests in pencil.
 * Always pair it with a word; the mark reinforces the word.
 */
export function Mark({
  kind,
  struck = true,
  size = 18,
  className,
}: {
  kind: MarkKind;
  struck?: boolean;
  size?: number;
  className?: string;
}) {
  const ink = !struck ? "text-ink-3" : kind === "tick" ? "text-success" : kind === "cross" ? "text-danger" : "text-warning";
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 18"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={struck ? 3.2 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("draw-mark shrink-0", ink, className)}
    >
      <path d={PATHS[kind]} pathLength={1} />
    </svg>
  );
}
