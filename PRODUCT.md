# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Mobile-first installable PWA. Reference viewports: 390 × 844 (mobile), 768 × 1024 (tablet), 1440 × 900 (desktop). These are reference sizes, not fixed layout constraints.

## Stack

Pinned by the master brief (Phase 1). The frontend is Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Motion, Lucide, Zustand, TanStack Query, Zod and Recharts. The backend is Rust (Axum, Tokio, SQLx, Serde, Tower, Argon2id, Tracing, Utoipa) on PostgreSQL (Neon). Offline storage uses IndexedDB through Dexie.js, and the PWA layer uses Serwist. The Rust backend is the only authority for business logic. Next.js API routes must not duplicate it.

## Users

- **Learners.** Aspiring licensed professional teachers in the Philippines preparing for the Licensure Examination for Teachers (LET). Each learner follows one track, set during Learner Setup and changeable in Settings: Elementary (with an optional specialization), or Secondary plus a major. Most study on phones, often in short sessions and on unreliable connections. Some rehearse full-length mock exams on tablets or desktops.
- **Administrators.** Content and exam managers. They author and import questions, configure exams, scoring, XP, ranks, goals and rewards, and monitor attempts and analytics. They work mostly on desktop.

## Product Purpose

Sulong prepares learners for the LET through realistic exam simulation, structured practice, review of weak areas and transparent performance analytics. Ethical, mastery-based motivation runs through all of it. Success means learners become measurably better prepared and more confident, and their confidence is backed by real performance rather than engagement metrics.

Tagline: Prepare. Progress. Prevail.

## Positioning

Sulong is an independent LET preparation platform. It is not an official PRC application, and the UI must say so clearly. Its distinguishing mechanism has three parts:

- server-authoritative mock board exams that behave like the real thing (strict timers, no feedback, session recovery);
- academic readiness kept strictly separate from gamified progress (XP, levels, ranks);
- readiness estimates that are transparent and never guarantee results.

## Operating Context

- **Exam modes:** Practice (untimed, immediate feedback), Challenge (timed, XP), Mock Board Exam (strict, realistic, no hints or feedback) and Review (spaced repetition of incorrect answers and weak competencies).
- **Interruptions:** closing or refreshing the app never resets an exam timer. Practice works fully offline. Restricted exams need server verification but can recover answers locally.
- **Primary learner navigation:** Home, Exams, Progress, Rewards and Profile. Navigation is hidden during active exams.
- **Admin navigation:** Overview, Users, Subjects, Question Bank, Exams, Goals, Achievements, Rewards, Reports, Announcements, Audit Logs and Settings.

## Capabilities and Constraints

- **Language:** English only.
- **Product name in the UI:** "Sulong". "PRC Ready" is retired as a UI name.
- **Strict terminology (binding):** Learner (not Player), Overview, Exam Readiness, Your Progress, Recent Exams, Recommended Review, Resume Exam, Estimated range, Passing mark, Challenge, Start Exam, Exam Selection, Exam Overview, Examination, Mock Board Exam, Practice, Review, Exam Results, Daily Goals, Weekly Goals, XP, Rewards, Exam History, Time's Up, Needs Improvement, Passed. New terms need approval.
- **Configurability:** every exam rule, passing score, XP value, rank threshold, goal and reward is admin-configurable and never hardcoded. Official LET rules must be verified against current PRC guidelines before defaults are set.
- **Phase:** currently Phase 2 (UI/UX design). Designs stay low-fidelity until layouts are approved. Colors, typography, branding and illustrations are not final.
- **Decided (B01 review, 2026-11-29):**
  - LET defaults are verified in `docs/requirements/let-exam-rules.md`: pass at a 75% general weighted average with no part below 50%. Weights and times come from the PRC exam program.
  - Elementary learners may also take a specialization.
  - The level curve (XP per level) is admin-configured, never fixed in design.
  - Rest days keep a study streak alive.
  - Start Exam always passes through Exam Overview (B04).
- **Open decisions:**
  - Readiness estimate formula. It must apply the PRC weights and the 50% floor for each part.
  - Official item counts, to be confirmed against the Board's Table of Specifications.

## Brand Commitments

- **Name:** Sulong. Tagline: "Prepare. Progress. Prevail."
- **Voice:** professional in appearance, motivational in language, rewarding in experience. Microcopy is short and supportive and never judgmental:
  - headings 1–4 words;
  - buttons 1–3 words;
  - descriptions of at most two short sentences;
  - motivational lines preferably under 12 words.
- **Approved motivational messages:** one per screen context, never rotating, and never shown during active exams.
- **Not:** childish gaming interfaces, heavy gradients, heavy shadows or cluttered dashboards.

## Evidence on Hand

No real learner data, question content, testimonials or statistics exist yet. All wireframe content is illustrative sample data and must be labeled as such. Never present it as production data or as real pass rates.

## Product Principles

1. Readiness is earned evidence. XP and rank never stand in for academic readiness.
2. One clear next step per screen. Learners spend time learning, not deciding where to go.
3. Encourage consistency without punishing rest. No manipulative streaks, scarcity or gambling mechanics.
4. Exam pressure comes from realistic rules and time limits, never from intimidating language or motion.
5. Every element must have a purpose: inform, guide, educate, motivate, measure, reward, protect or enable action.

## Accessibility & Inclusion

- WCAG 2.2 AA.
- Touch targets of at least 44 × 44 CSS px.
- Full keyboard navigation.
- Respect `prefers-reduced-motion`.
- Status is never conveyed by color alone.
- Layouts must work on low-end Android phones and on slow or offline connections.
