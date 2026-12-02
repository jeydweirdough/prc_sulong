import { LOADING, type LoadingContext } from "@/shared/content";
import { cn } from "@/shared/lib/utils";
import { SulongLogo } from "@/shared/components/wordmark";

/**
 * The one loading screen: a teal ring with a sun arc turning around the Sulong logo,
 * a fixed motivational line for the context, and a quiet "what's happening" note.
 * Spins only when motion is allowed; with reduced motion the arc stays still.
 */
export function Loader({
  context = "app",
  fullScreen = false,
  className,
}: {
  context?: LoadingContext;
  fullScreen?: boolean;
  className?: string;
}) {
  const { message, note } = LOADING[context];
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-5 px-6 text-center",
        fullScreen ? "min-h-dvh" : "min-h-[60dvh]",
        className,
      )}
    >
      <span aria-hidden className="relative grid size-20 place-items-center">
        <span className="absolute inset-0 rounded-full border-[6px] border-teal/10" />
        <span className="loader-spin absolute inset-0 rounded-full border-[6px] border-transparent border-t-sun border-r-sun" />
        <SulongLogo className="size-11" />
      </span>
      <span className="flex max-w-[280px] flex-col gap-1.5">
        <span className="text-lg leading-snug font-bold text-balance text-ink">
          {message}
        </span>
        <span className="text-sm text-ink-3">{note}</span>
      </span>
    </div>
  );
}
