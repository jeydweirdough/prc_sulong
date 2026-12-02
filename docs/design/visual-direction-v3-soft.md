# Visual Direction (v3): Soft Green

v3 is the current direction. It follows the user's chosen reference kit (`reference/soft-green-kit.png`) for **structure and style**, while the content and artwork are Sulong's own. Earlier versions are kept for history: `visual-direction-v1.md` (answer-sheet ovals) and `visual-direction-v2-booklet.md` (paper booklet).

## Decisions (user, 2026-11-30)

- Take the reference's structure and its soft style: rounded cards, light shadows, illustrations, friendly buttons.
- Green is the brand colour.
- From the reference: an onboarding carousel, tabbed Create Account | Login with success screens, and a home screen with carousels.
- No Google sign-in.
- One look everywhere (user, 2026-12-01): the v2 paper booklet was removed from the exam, answer review and offline runner, because the jump between styles felt inconsistent.

## Tokens (`apps/web/src/styles/tokens.css`)

| Role | Value |
|---|---|
| Brand `--primary` (bears white text, 5.0:1; legal as text) | #15803D |
| `--primary-fill` (decorative only: blobs, bars, focus; never text) | #22C55E |
| `--primary-soft` (soft buttons, active pills) | #E7F7ED |
| Page `--bg` / card `--surface` | #F6F8F7 / #FFFFFF |
| Radius: control / card / sheet | 12 / 18 / 28 px |
| Card shadow `--shadow-card`, lifted `--elevation` | soft, low |
| Font | Poppins (self-hosted), 400 to 700 |

A dark theme follows `prefers-color-scheme` and the Settings override.

## Patterns

- **Shell:** a white header, and on phones a white bottom nav with a green active pill; from 768 px, a white sidebar.
- **Cards:** the `card` utility (white, rounded, light lift). Horizontal rows use the `carousel` utility (snap scrolling, bleeds to the edge on phones).
- **Lists:** rounded thumbnail, title, meta, and a small green action on the right.
- **Buttons:** primary is solid green. The secondary action is soft green (`bg-primary-soft text-primary`); destructive is red outline.
- **Illustrations:** flat SVGs in `apps/web/src/shared/illustrations`, in brand greens with an amber accent and a soft blob behind.
- **Correct = green**, which is also the brand colour. So correctness always comes with a tick mark and a word, never colour alone.

## One kit

Every learner screen builds from the same pieces, so the app stays consistent:

- `shared/ui` primitives: Button, Section/SectionHeader, StatusTag, Field, Tabs, ProgressBar, Mark.
- `shared/ui/kit.tsx`:
  - SectionHead and the "See All" link
  - PillLink, PillButton and smallButton (one 36 px green pill face)
  - ThumbRow and MetaLine
  - Carousel
  - AvatarInitial
  - Tile
  - SoftBar
  - StatChip
  - Pill

The exam screen uses the same patterns as the rest of the app:
- a white header with a timer pill and a progress bar;
- a strip of round question chips;
- the question as a card, with choices as rounded cards;
- a white footer with a rounded top. **Next** is the primary action, and **Submit** becomes primary only on the last question.

Answer review and the offline runner reuse the same question card.
