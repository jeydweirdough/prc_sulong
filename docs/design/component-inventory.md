# Reusable Component Inventory

**Ownership rules:**

- **`shared/ui`** holds shadcn/ui primitives, restyled once from central tokens. Every portal uses them.
- **`shared/components`** holds compositions used by both portals.
- **`features/<module>/components`** holds domain components owned by one feature.

A domain component graduates to shared only when a second feature needs it.

Every interactive component specifies these states: default, hover, focus-visible, active, disabled (with a reason), loading and error.

## 1. Primitives (`shared/ui`, shadcn/ui base)

| Component | Notes |
|---|---|
| Button | Variants: primary, secondary, ghost, destructive. Sizes: md (44 px minimum height) and lg (52 px). Loading keeps the label width. Disabled requires a reason, shown as helper text or a tooltip. |
| IconButton | 44 × 44 target and a required `aria-label`. |
| Link | Used for inline "View all". It stays an underlined text link and is never a button-styled link. |
| Card / Section | One surface level only. Nested cards are not allowed. Sections inside a card use rules and spacing. |
| Progress (linear) | Value, max and label are required. The accessible text reads "12 of 20 questions". |
| Badge / StatusTag | Text first, always (for example "Passed" or "Needs Improvement"). An icon is optional, and color is never the only signal. |
| Skeleton | Matches the final layout geometry so nothing shifts on load. |
| Alert (inline) | Info, warning and error. Always includes a recovery action when one exists. |
| Sheet / Dialog | Sheet: B06 navigator and mobile filters. Dialog: irreversible actions only (B07). |
| Tabs / SegmentedControl | Used for Daily and Weekly Goals and for admin config tabs. |
| Tooltip / Popover | Never the only place information lives. Tooltips do not work on touch. |
| Form fields | Input, Select, Textarea, Checkbox, Radio and Switch. Labels sit above the field and errors sit below it. Validation uses Zod. |
| Table (virtualized) | Admin lists. Cursor pagination, server sort and filter, and sticky header. |
| Toast | Background events only (sync complete, import finished). Never the only confirmation of a user action. |

## 2. Shared compositions (`shared/components`)

| Component | Used in | Purpose |
|---|---|---|
| **AppShell** | All B and C screens | Chooses the bottom navigation, the icon rail or the sidebar by breakpoint, and hosts the TopBar and ConnectivityStrip. |
| **FocusShell** | B05 | Exam-only chrome with no navigation. It holds the ExamHeader, the question area and the navigator trigger. |
| **TopBar** | All B and C screens | Title or wordmark, Back, NotificationBell and the profile shortcut (desktop). |
| **BottomNav / NavRail / Sidebar** | Learner (5 items), admin (sidebar only) | One navigation config drives all three renderings, so mobile and desktop stay consistent. |
| **ConnectivityStrip** | Global | Shows "You're offline. Showing data from 8:42 PM." and the sync queue count. It appears and disappears without layout jumps. |
| **SectionHeader** | All dashboard sections | Heading (1–4 words), an optional meta line and an optional "View all" link. It never has an eyebrow or kicker. |
| **EmptyState** | All lists | Explains what will appear and how to make it appear, with one action. Never just "Nothing here." |
| **ErrorState (section-level)** | All data sections | Names the problem and offers Try Again. Sibling sections stay usable. |
| **StatRow** | B01, B08, B17, C01 | A label and value pair with an optional delta and context ("68% · last 5 exams"). It is not a hero-metric tile. |
| **DataFreshness** | Offline and cached views | Shows "Updated 8:42 PM". |

## 3. Learner domain components

| Component | Owner | Used in | Notes |
|---|---|---|---|
| **NextStepCard** | learning | B01 | The single primary action on Home. Variants: `recommended`, `in-progress` (Resume), `first-visit`, `offline-blocked`, `expired` (Time's Up, View Results). |
| **ReadinessEstimate** | analytics | B01, B17, B08 | A range band on a 0–100 track with a passing-mark tick, the evidence count and an expandable "How it's calculated". Locked state: "Unlock after 1 Mock Board Exam." |
| **ProgressSummary** | gamification | B01, B16 | Level, rank, XP bar with "N XP to Level X", and StreakWeek. Kept visibly separate from ReadinessEstimate. |
| **StreakWeek** | gamification | B01, B16 | Seven day markers (studied, today, rest or future) with text equivalents. It never has punishing copy. |
| **GoalItem / GoalList** | gamification | B01, B12, B13 | Label, count progress, XP value and done state. The row is a link to the activity that advances it. |
| **ReviewTopicItem** | learning | B01, B11, B08, B17 | Topic, subject, accuracy, item count and a Review action. |
| **ExamActivityRow** | examination | B01, B18 | Mode, subject, score, StatusTag and date. The row links to B08. |
| **ExamModeOption** | examination | B02 | Mode name, one-line description, rules summary and lock reason. |
| **ExamRulesList** | examination | B04, C11 preview | Duration, items, passing requirement, attempts left, hints and feedback policy. |
| **ExamHeader** | examination | B05 | Exam name, ExamTimer, save status and Exit. |
| **ExamTimer** | examination | B05, NextStepCard | Displays the server deadline. Accessible announcements at configured thresholds only, with no ticking announcements. Optional "hide timer" for learner focus. |
| **QuestionView / ChoiceList** | examination | B05, B09, B10 | Radio semantics with full-row targets. Review variant shows correct and selected answers plus the explanation. |
| **QuestionNavigatorGrid** | examination | B06 | Answered, unanswered, marked and current states, each with shape and text, not only color. |
| **SyncQueueIndicator** | sync | ConnectivityStrip, B05, B22 | Shows the pending count, the last sync time and Retry. |
| **AchievementBadge** | achievements | B14, B16, B08 | Earned or locked (with the requirement shown). Locked badges are never mystery boxes. |

## 4. Admin domain components

These are defined in detail when C01 and C06 to C18 are designed.

| Component | Owner | Used in |
|---|---|---|
| FilterBar (server-side) | shared | C02, C06, C09, C22 |
| VersionHistoryPanel | question-bank, exams | C07, C11 |
| QuestionStatusTag (Draft / Published / Archived) | question-bank | C06, C07 |
| ImportMappingTable / ValidationReport | question-bank | C08 |
| PoolRuleBuilder / WeightingTable | exams | C10 |
| ConfigForm with ImpactPreview | system-config | C11, C14, C15, C18 |
| AuditEntry | audit | C22 and inline "Last changed by" |
| LiveAttemptTable | exams | C12 |

## 5. Explicitly not built

- Rotating motivational banners.
- Confetti or celebration animations.
- Mystery or loot rewards.
- Hero-metric KPI tiles.
- Decorative illustrations, for now.

Each of these conflicts with the brief or its ethical gamification rules.
