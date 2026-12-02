# Information Architecture

## 1. Structure at a glance

Sulong has three zones with separate entry points. Each zone has its own layout shell:

| Zone | Shell | Who |
|---|---|---|
| **Public & Authentication** (A) | Centered single column, no app navigation | Visitors and signed-out users |
| **Learner Portal** (B) | Bottom navigation on mobile; side navigation on tablet and desktop | Learners |
| **Admin Portal** (C) | Side navigation with top bar; desktop-first, responsive down to tablet | Administrators |

Two more shells exist:

- **Focus shell:** used for B05 Examination and its children. It hides all navigation and shows only the exam header, the timer and the question navigator.
- **Overlay layer:** sheets and dialogs. Only B06 and B07 use it, and B07 only because a submission is irreversible.

## 2. Learner sitemap

There are exactly five primary destinations. Every secondary screen lives under one parent, so the current location always shows in the navigation.

```
Home ─────────── B01 Overview
│                 ├─ B12 Daily Goals          (from the "Daily Goals" section)
│                 ├─ B11 Review               (from "Recommended Review")
│                 ├─ B18 Exam History         (from "Recent Exams")
│                 └─ B20 Notifications        (top-bar bell, reachable from every learner screen)
│
Exams ────────── B02 Exam Selection           (mode picker: Practice · Challenge · Mock Board Exam · Review)
│                 ├─ B03 Subject Selection
│                 │    └─ B04 Exam Overview
│                 │         └─ B05 Examination           [Focus shell]
│                 │              ├─ B06 Question Navigator   [sheet]
│                 │              └─ B07 Submission Confirmation [dialog]
│                 │                   └─ B08 Exam Results
│                 │                        └─ B09 Answer Review
│                 ├─ B10 Practice             (Practice entry, subject and topic sets)
│                 ├─ B11 Review               (canonical home; Home links here)
│                 └─ B22 Offline Library      (downloaded practice sets)
│
Progress ─────── B17 Performance Analytics    (landing: readiness, mastery, trends)
│                 ├─ B18 Exam History         (canonical home)
│                 │    └─ B08 Exam Results → B09 Answer Review
│                 └─ B13 Weekly Goals         (B12 Daily Goals as a tab)
│
Rewards ──────── B16 Rewards                  (landing: level, rank, XP, unlockables)
│                 ├─ B14 Achievements
│                 └─ B15 Leaderboard          (optional, off by default, learner opt-in)
│
Profile ──────── B19 Profile
                  ├─ B21 Settings             (track and major, notifications, offline storage, privacy)
                  └─ B22 Offline Library      (storage management view)
```

### Placement decisions

- **Each screen has one canonical parent.** Some screens have several entry points: B11 Review and B18 Exam History are reachable from Home and from their canonical parent. The navigation highlights the canonical parent, and Back returns to the screen the learner came from.
- **Goals sit under Progress, not Rewards.** Goals measure study behaviour, while Rewards recognise outcomes. The Home summary of today's goals links to B12.
- **The Leaderboard sits under Rewards and is opt-in.** This follows the ethical gamification principles: competition is never a default.
- **B22 Offline Library has two doors.** Exams handles "study offline" (content). Profile handles "manage downloads" (storage). Both open the same screen.

## 3. Public & Authentication flow

```
A01 Splash ─→ (session?) ─yes→ B01 Overview  /  C01 Admin Overview (by role)
              └─no→ A02 Onboarding (first launch only) ─→ A03 Sign In ⇄ A04 Sign Up
                                                          A03 ─→ A05 Forgot Password
                                                          A04 ─→ A06 Email Verification ─→ A07 Learner Setup ─→ B01 Overview
```

A07 Learner Setup collects the learner's track (Elementary with an optional specialization, or Secondary plus a major), a target exam date (optional) and a daily study goal. Everything in B is filtered to that track.

## 4. Admin sitemap

```
Overview ─────── C01 Admin Overview
Users ────────── C02 User Management → C03 Learner Details
Subjects ─────── C04 Subject Management → C05 Topic Management (topics and competencies)
Question Bank ── C06 Question Bank → C07 Question Editor
                                   → C08 Question Import
Exams ────────── C09 Exam Management → C10 Exam Builder → C11 Exam Settings
                                     → C12 Exam Monitoring
                                     → C13 Exam Results
Goals ────────── C17 Goal Management
Achievements ─── C16 Achievement Management
Rewards ──────── C18 Reward Management
                 ├─ C14 XP Configuration       (tab)
                 ├─ C15 Rank Management        (tab)
                 └─ C19 Leaderboard Management (tab)
Reports ──────── C20 Reports & Analytics
Announcements ── C21 Announcements
Audit Logs ───── C22 Audit Logs
Settings ─────── C23 System Settings
```

There are 12 primary admin items. Grouping them under four sidebar headings cuts the scanning load (Hick and Miller):

- **Content:** Subjects, Question Bank, Exams
- **Learners:** Users, Reports
- **Motivation:** Goals, Achievements, Rewards
- **System:** Announcements, Audit Logs, Settings

Overview sits above all four groups. Whether to keep these groups is an open decision for C01.

## 5. Screen hierarchy (depth)

| Depth | Learner | Admin |
|---|---|---|
| 0 (nav root) | B01, B02, B17, B16, B19 | C01, C02, C04, C06, C09, C17, C16, C18, C20, C21, C22, C23 |
| 1 | B03, B10, B11, B22, B18, B13, B12, B14, B15, B20, B21 | C03, C05, C07, C08, C10, C12, C13, C14, C15, C19 |
| 2 | B04 | C11 |
| 3 (focus) | B05 + B06 / B07 overlays | — |
| 4 | B08 | — |
| 5 | B09 | — |

**Interaction budget (one to three interactions for core activities):**

- **Start the recommended exam:** Home → Start Exam (B04) → Start. That is two taps.
- **Resume an interrupted exam:** Home → Resume Exam. That is one tap and skips B04.
- **Review weak topics:** Home → Review. That is one tap.
- **See last results:** Home → Recent exam row (B08). That is one tap.

## 6. Proposed routes (Next.js App Router)

These are proposals for Phase 3 review. The design only depends on the hierarchy above.

```
/                          A01 (redirects by session and role)
/welcome                   A02
/sign-in  /sign-up  /forgot-password  /verify-email  /setup
/home                      B01
/home/notifications        B20
/exams                     B02
/exams/[mode]              B03   (mode = practice | challenge | mock-board | review)
/exams/[mode]/[examId]     B04
/attempts/[attemptId]      B05   (focus shell; the attempt is server-owned and recovers on reload)
/attempts/[attemptId]/results   B08
/attempts/[attemptId]/review    B09
/exams/practice            B10
/exams/review              B11
/exams/offline             B22
/progress                  B17
/progress/history          B18
/progress/goals            B12 / B13 (tabbed: ?period=day|week)
/rewards                   B16
/rewards/achievements      B14
/rewards/leaderboard       B15
/profile                   B19
/profile/settings          B21
/admin/...                 C01–C23 (mirrors the admin sitemap)
```

`/attempts/[attemptId]` is keyed by attempt, not by exam, so a reload or a reopened app lands back on the live server-timed session.

## 7. Global navigation behaviour

| Concern | Rule |
|---|---|
| **Current location** | The active nav item is shown by its icon, a weight change and an indicator, never by color alone. `aria-current="page"` is set on the active item. |
| **Back** | Top-bar Back appears at depth 1 and below. It follows browser history and falls back to the canonical parent on deep links. |
| **Active exam** | The focus shell removes the bottom and side navigation. Leaving goes through an explicit "Exit" in the exam header. Exiting a timed exam keeps the server timer running, and the screen says so. |
| **Resume** | Any live attempt surfaces as the primary card on Home. It also shows as a persistent "Exam in progress" strip on other learner screens. |
| **Notifications** | The top-bar bell appears on every learner root screen. There are no pop-ups. Reminders are learner-configured and off by default except exam deadlines. |
| **Offline** | A status strip appears under the top bar on every screen. Features that need a connection are disabled, with the reason shown, rather than hidden, so learners keep their bearings. |
| **Breakpoints** | Below 768 px: bottom navigation (5 items) and a top bar. From 768 to 1199 px: a 72 px icon rail with labels. From 1200 px: a 240 px sidebar. |
