import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * Soft circular score ring. Green arc for a pass (or an ungraded practice), amber otherwise.
 * Decorative: the score and its verdict word are always printed as text beside it.
 */
export function ScoreRing({
  value,
  tone,
  size = 148,
  stroke = 12,
  children,
  className,
}: {
  value: number;
  tone: "success" | "warning";
  size?: number;
  stroke?: number;
  children?: ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value));
  return (
    <div className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        {v > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone === "success" ? "var(--success-fill)" : "var(--warning-fill)"}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(v / 100) * c} ${c}`}
          />
        ) : null}
      </svg>
      <div className="relative flex flex-col items-center leading-none">{children}</div>
    </div>
  );
}
