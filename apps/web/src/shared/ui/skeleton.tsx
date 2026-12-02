import { cn } from "@/shared/lib/utils";

/** Matches final geometry. Pulses only when reduced motion is not requested. */
export function Skeleton({ className, ...props }: React.ComponentProps<"span">) {
  return <span aria-hidden className={cn("sk-pulse block rounded-lg bg-surface-2", className)} {...props} />;
}

/** Rows of skeleton lines inside a section, for list-shaped content. */
export function SkeletonRows({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("divide-y divide-line", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 py-2.5">
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="h-4 w-12" />
        </div>
      ))}
    </div>
  );
}
