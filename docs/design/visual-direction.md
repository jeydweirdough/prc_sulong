# Visual Direction (v4): The Answer Booklet, in green

This is the current direction, chosen by the user on 2026-12-01. The look is the **new_test_creation design system** ("The Graded Blue Book", `new_test_creation/DESIGN.md`), with green as the cover colour. The **structure and liveliness** come from the reference kit (`reference/soft-green-kit.png`).

History:
- `visual-direction-v1.md`: answer-sheet ovals.
- `visual-direction-v2-booklet.md`: the booklet in blue.
- `visual-direction-v3-soft.md`: the rounded soft-green version, replaced because the user preferred the booklet.

## Look (from new_test_creation)

- **Paper.** Desk stock `#F4F5F2`, leaf `#FBFCFA`, sunk leaf `#EBEDE8`, hairline rules. Every corner is square. There are no shadows except on dialogs, sheets and the exit bar.
- **Type.** Three self-hosted faces:
  - Archivo for reading;
  - Archivo Narrow caps for printed labels (the `label` utility);
  - Courier Prime only for measurements: timers, scores, counts, question numbers (the `measure` utility).
- **Cover green `#15803D`** owns whole regions: the stitched header strip on phones, the rail from 768 px, the exam cover strip, the home banner, and primary buttons.
- **Marks.**
  - Correct is the tick green (olive `#3D6F28` text), distinct from the brand green, with a drawn tick and a word.
  - Wrong is the examiner's red with a drawn cross.
  - Caution is amber.
  - Colour is never the only signal.
- **Exam, answer review and offline runner.**
  - Exam and offline runner: the question sits on a ruled leaf (28 px pitch) with a red margin rule holding the question number in Courier.
  - All three: choices are hairline-ruled rows with lettered answer-sheet ovals.
  - Exam only: a sticky row of square item tabs. Current is ink, answered is green with a folded corner, marked carries a flag.

## Structure (from the kit)

- **Onboarding:** a carousel with illustrations, dots, Skip and Next.
- **Welcome:** Create Account / Login.
- **Sign-in:** a tabbed Create Account | Login screen, with a hero above.
- **Success screens** after sign-up and password reset.
- **Home:**
  - greeting and track chip;
  - green next-step banner;
  - progress strip;
  - "Exams for you" carousel;
  - goals.
- **Lists:** thumbnail rows with a small green action. **Profile:** a menu list with a red outlined Sign Out button.

## Liveliness

- Flat illustrations live in `apps/web/src/shared/illustrations`.
- Ink-and-paper motion:
  - content sections slide in sideways and settle, staggered (`leaf-in`);
  - drawn ticks and crosses draw as a stroke (`draw-mark`);
  - buttons press down 1 px.
- Nothing bounces, and reduced motion shows every state instantly.

## Where things live

- Tokens: `apps/web/src/styles/tokens.css`, light plus a "night booklet" dark theme.
- Utilities (`apps/web/src/app/globals.css`):
  - `card`
  - `ruled`
  - `margin-leaf`
  - `stitched`
  - `leader`
  - `carousel`
  - `label`
  - `measure`
  - `tnum`
  - `leaf-in`
  - `draw-mark`
  - `press`
- Components: `shared/ui` primitives plus the shared kit `shared/ui/kit.tsx`. Every screen builds from these.
