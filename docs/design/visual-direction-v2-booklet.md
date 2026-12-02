# Visual Direction (v2): The Answer Booklet

v2 replaces v1 (kept in `visual-direction-v1.md` for history). It adapts the "Graded Blue Book" system from the user's Getmeds Test Creation project (`new_test_creation/DESIGN.md`) to Sulong. Learners mostly use phones, so every rule is set mobile first.

## Thesis

A LET review is an exam booklet and its answer sheet. Sulong is drawn as that material: pale paper stock, square corners, ruled leaves with a printed red margin, and cover blue that owns whole regions. The answer-sheet oval from v1 stays, because it is the object LET examinees actually shade.

## What changed from v1

| v1 | v2 |
|---|---|
| White cards, 10–14 px radius | Leaf panels on stock, 0 px radius |
| System font | Archivo (reading), Archivo Narrow (printed labels), Courier Prime (measurements only), self-hosted in `apps/web/public/fonts` |
| Blue as an accent | Cover blue (#1D3FA6) owns regions: the phone header strip, the desktop rail, the exam cover strip, the auth board |
| Boxed choices | Choices are ruled rows on a leaf; the question sits on a 28 px ruled field right of a red margin that holds the item number |
| Icon ticks | Drawn SVG tick / cross / part-mark strokes (`shared/ui/mark.tsx`), always beside a word |
| Rounded pills | Square badges in Archivo Narrow caps with a 7 px square lamp |
| Cards of figures | Ledgers: label, dashed leader, Courier figure |

## Rules

- **Fill or read.** Fill-only values (`--primary-fill`, `--success-fill`, `--warning-fill`) draw strokes, rules and focus. Text on stock uses the text values (`--primary`, `--success`, `--warning`, `--danger`).
- **Whole regions.** Cover blue appears as a whole strip, rail or board, never as a sprinkled accent.
- **Margin is furniture.** `--margin-rule` is printed stock, never an error colour.
- **Never colour alone.** Badges carry a lamp and a word, answered item tabs carry a folded corner, the countdown changes its label ("Time left" to "Hurry"), and ticks and crosses come with words.
- **Rule, not gap.** Siblings are divided by 1 px rules. Boxes nest one deep at most and flatten on phones.
- **Shadows** only on dialogs, sheets and toasts (one value: `--elevation`).
- **Type.** 12 px floor, no 14 px step. Scale: 12 / 13 / 15 / 17 / 19 / 22 / headline. Inputs are 16 px so iOS does not zoom on focus.
- **Touch.** Tap targets are at least 44 px. Choice rows are at least 52 px.

## Tokens and utilities

Tokens: `apps/web/src/styles/tokens.css` (light and a "night booklet" dark theme). Tailwind names: `bg`, `surface`, `surface-2`, `line`, `line-strong`, `line-faint`, `margin`, `ink`–`ink-4`, `board` / `board-deep` / `board-ink` (cover blue; not `cover`, which Tailwind uses for background-size), `primary*`, `success*`, `warning*`, `danger*`.

Utilities in `apps/web/src/app/globals.css`: `measure` (Courier figures), `label` (printed caps), `ruled` (28 px ruled field), `margin-leaf` (red margin), `stitched` (cover edge), `leader` (ledger leader rule).

## Signature surfaces

- **Exam (B05).** Cover strip with the title in printed caps and the countdown in Courier. Below it is a sticky item index: current = ink, answered = green with a folded corner, marked = flag. Then the ruled leaf, and a foot bar with the answered tally.
- **Results.** A circled total, tally bars per part, and pass / not yet badges with words.
- **Overview.** Ledgers instead of metric tiles.
