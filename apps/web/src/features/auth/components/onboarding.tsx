"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ACTIONS, TERMS } from "@/shared/content";
import {
  OnboardingPracticeIllustration,
  OnboardingReadinessIllustration,
  OnboardingStreakIllustration,
} from "@/shared/illustrations";
import { cn } from "@/shared/lib/utils";
import { ONBOARDED_KEY } from "./splash";

/** Remember that this device has seen the intro, so the splash skips it next time. */
export function markOnboarded() {
  try {
    localStorage.setItem(ONBOARDED_KEY, "1");
  } catch {
    /* storage blocked */
  }
}

const SLIDES = [
  {
    title: "Practice like the real LET",
    body: "Board-style questions and focused practice, built for Filipino teacher candidates.",
    Art: OnboardingPracticeIllustration,
  },
  {
    title: `See your ${TERMS.examReadiness}`,
    body: "Track every subject and know where to focus next. An estimate, never a guarantee.",
    Art: OnboardingReadinessIllustration,
  },
  {
    title: "Keep your streak going",
    body: `${TERMS.dailyGoals} and small wins keep you moving toward your license.`,
    Art: OnboardingStreakIllustration,
  },
] as const;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A02 Onboarding: three swipeable slides (scroll-snap). Touch swipes natively; mouse drag,
 * arrow keys, the dots and Next all move between slides. Skip or Get Started marks the intro
 * as seen and opens Welcome.
 */
export function Onboarding() {
  const router = useRouter();
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;

  const goTo = useCallback((n: number) => {
    const el = track.current;
    if (!el) return;
    const k = Math.max(0, Math.min(SLIDES.length - 1, n));
    const restoreSnap = () => {
      el.style.scrollSnapType = "";
    };
    if (prefersReducedMotion()) {
      el.scrollTo({ left: k * el.clientWidth, behavior: "auto" });
      restoreSnap();
    } else {
      el.scrollTo({ left: k * el.clientWidth, behavior: "smooth" });
      // Snap is paused during a mouse drag; restore it once the smooth scroll lands.
      if (el.style.scrollSnapType) {
        el.addEventListener("scrollend", restoreSnap, { once: true });
        window.setTimeout(restoreSnap, 600);
      }
    }
    setI(k);
  }, []);

  // Keep the current slide aligned when the viewport resizes.
  useEffect(() => {
    const onResize = () => {
      const el = track.current;
      if (el) el.scrollLeft = i * el.clientWidth;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [i]);

  const onScroll = () => {
    const el = track.current;
    if (!el || drag.current || !el.clientWidth) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== i && k >= 0 && k < SLIDES.length) setI(k);
  };

  const finish = () => {
    markOnboarded();
    router.push("/welcome");
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowLeft: i - 1,
      Home: 0,
      End: SLIDES.length - 1,
    };
    if (e.key in map) {
      e.preventDefault();
      goTo(map[e.key]);
    }
  };

  // Mouse drag for desktop; touch and pen use native scrolling with snap.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget;
    drag.current = { x: e.clientX, left: el.scrollLeft };
    el.setPointerCapture(e.pointerId);
    el.style.scrollSnapType = "none";
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    e.currentTarget.scrollLeft =
      drag.current.left - (e.clientX - drag.current.x);
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const dx = e.clientX - d.x;
    const threshold = e.currentTarget.clientWidth * 0.15;
    goTo(Math.abs(dx) > threshold ? i + (dx < 0 ? 1 : -1) : i);
  };

  return (
    <div className="flex flex-1 flex-col">
      <div
        ref={track}
        role="region"
        aria-roledescription="carousel"
        aria-label="Introducing Sulong"
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="flex flex-1 cursor-grab snap-x snap-mandatory overflow-x-auto overscroll-x-contain select-none [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary-fill active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map(({ title, body, Art }, k) => (
          <section
            key={title}
            aria-roledescription="slide"
            aria-label={`${k + 1} of ${SLIDES.length}`}
            aria-hidden={k !== i}
            className="flex w-full shrink-0 snap-center snap-always flex-col items-center justify-center px-5 pt-12 pb-2 text-center"
          >
            <Art className="pointer-events-none w-full max-w-[360px]" />
            <h2 className="mt-8 text-[1.625rem] leading-tight font-bold tracking-[-0.015em] text-balance">
              {title}
            </h2>
            <p className="mt-3 max-w-[30ch] text-[0.9375rem] text-ink-3">
              {body}
            </p>
          </section>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        Slide {i + 1} of {SLIDES.length}: {SLIDES[i].title}
      </p>

      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-7">
        {last ? (
          <span aria-hidden className="min-w-16" />
        ) : (
          <button
            type="button"
            onClick={finish}
            className="motion-state inline-flex min-h-11 min-w-16 items-center px-3 text-[0.9375rem] font-medium text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            {ACTIONS.skip}
          </button>
        )}

        <div className="flex items-center">
          {SLIDES.map((s, k) => (
            <button
              key={s.title}
              type="button"
              onClick={() => goTo(k)}
              aria-label={`Go to slide ${k + 1}`}
              aria-current={k === i ? "step" : undefined}
              className="group grid size-11 place-items-center"
            >
              <span
                aria-hidden
                className={cn(
                  "block h-2 transition-[width,background-color] duration-[var(--motion-base)] motion-reduce:transition-none",
                  k === i
                    ? "w-6 bg-primary"
                    : "w-2 bg-line-strong group-hover:bg-ink-4",
                )}
              />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={last ? finish : () => goTo(i + 1)}
          aria-label={last ? undefined : ACTIONS.next}
          className={cn(
            "motion-state inline-flex min-h-14 min-w-14 items-center justify-center gap-2 whitespace-nowrap bg-primary font-semibold text-primary-ink shadow-[var(--elevation)] hover:bg-primary-deep [&_svg]:size-6 [&_svg]:shrink-0",
            last && "px-5",
          )}
        >
          {last ? "Get Started" : null}
          <ArrowRight aria-hidden />
        </button>
      </div>
    </div>
  );
}
