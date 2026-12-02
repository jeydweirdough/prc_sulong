# Visual Direction (v1, for the build)

The low-fi layouts B01 and B02 are approved. This file turns them into a production visual system. It is set to Restrained, the color strategy for Operate mode surfaces.

## Thesis: the answer sheet

LET examinees spend their test day shading ovals on an answer sheet. Sulong borrows that one native object and uses it consistently:

- **Choices** in an exam are lettered ovals (A, B, C, D) that fill solid when selected, never generic radio buttons.
- **Goal checks, streak days and question navigator cells** use the same oval and filled-oval language.
- **Progress** shows as flat, filled bars, never as rings or glowing gauges.

Everything else is quiet, familiar product UI. Expression lives in that one motif and in exact typography, not in decoration.

## Scene

Learners study late on budget Android phones and on borrowed laptops at review centres. Both a light theme and a dark theme follow `prefers-color-scheme`. Light is the default for daytime use, and dark matters for night study.

## Tokens (CSS variables in `apps/web/src/styles/tokens.css`)

| Role | Light | Dark |
|---|---|---|
| `--bg` (page) | #F4F5F7 | #0E1116 |
| `--surface` | #FFFFFF | #161A21 |
| `--surface-2` (rails, wells) | #EEF0F3 | #1D222B |
| `--line` | #DADDE3 | #2A303B |
| `--ink` | #14171F | #E9ECF1 |
| `--ink-2` (secondary text) | #4A5160 | #A9B0BD |
| `--ink-3` (meta, at least 4.5:1 on surface) | #5F6675 | #8E96A4 |
| `--primary` ("Sulong blue") | #1D3FA6 | #7F9CF5 |
| `--primary-ink` (text on primary) | #FFFFFF | #0E1116 |
| `--primary-soft` | #E7ECFA | #1F2A4D |
| `--success` (Passed, done) | #17703A | #5CC98A |
| `--warning` (Needs Improvement) | #9A4A07 | #F0A657 |
| `--danger` (errors, Time's Up) | #B42318 | #F2877D |

Status always pairs its color with a text label and an icon.

**Type:**

- **Families:** the system UI stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) for speed and offline use. `font-variant-numeric: tabular-nums` for all numbers.
- **Scale** (rem): 0.8125, 0.875, 1, 1.125, 1.375, 1.75.
- **Weights:** 400, 600 and 700. Headings use `text-wrap: balance`.

**Shape and depth:**

- Radius: 10 px for controls and 14 px for sections.
- 1 px borders. No shadows, except a single subtle elevation on sheets and dialogs (`0 8px 24px rgb(0 0 0 / .12)`).

**Motion:**

- 150–200 ms ease-out for state changes only: choice fill, disclosure and sheet slide.
- Everything is off under `prefers-reduced-motion`.
- No page-load choreography and no celebratory motion.

**Icons:** Lucide at 20 px, stroke 2.

**Browser surfaces:**

- `::selection` uses `--primary-soft`.
- `accent-color` is set to `--primary`.
- Focus rings are a 2 px `--primary` outline with a 2 px offset.
- Scrollbar color comes from `--line`.

## Bans (from the brief and the craft floor)

- Gradients, glass effects and heavy shadows.
- Confetti.
- Hero-metric tiles.
- Same-size icon-card grids.
- Kickers or eyebrows above headings.
- Colored side-stripe borders.
- Emoji used as icons.
