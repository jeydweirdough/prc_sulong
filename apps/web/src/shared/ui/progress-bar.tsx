import { cn } from "@/shared/lib/utils";

/**
 * Flat filled bar. Pass `label` to expose it as a progressbar with text ("12 of 20 questions");
 * omit it when the value is already stated in adjacent text, and the bar is presentational.
 */
export function ProgressBar({
  value,
  max,
  label,
  size = "md",
  className,
}: {
  value: number;
  max: number;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const a11y = label
    ? { role: "progressbar" as const, "aria-valuenow": value, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuetext": label, "aria-label": label }
    : { "aria-hidden": true as const };
  return (
    <div
      {...a11y}
      className={cn("w-full overflow-hidden rounded-full bg-surface-2", size === "sm" ? "h-2" : "h-3", className)}
    >
      <div className="h-full rounded-full bg-primary-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
