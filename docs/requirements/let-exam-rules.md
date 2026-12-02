# LET Examination Rules: Verified Defaults

**Checked:** 2026-11-29. Re-check before every PRC exam cycle.
**Status:** these are the starting values seeded into admin configuration. They are not hardcoded, and admins can change every one.

## Passing rule

A learner passes when both of these are true:

- the **general weighted average is at least 75%**, and
- **no part scores below 50%**.

Both conditions are needed. A learner can average 75% and still fail by scoring under 50% in one part. This rule is set by the Board for Professional Teachers, not by RA 7836 itself, so it can change between cycles.

- **Confidence:** high. Every source agrees, but the primary text is a Board resolution that we have not obtained.
- **Product impact:** Sulong's scoring engine and readiness estimate must check both conditions. B01 shows the 75% average as the passing mark. B17 must show the 50% floor for each part.

## Parts, weights and time allotments

**Source:** the PRC exam program for September 2025 (primary).

| Level | Part | Weight | Time |
|---|---|---|---|
| Elementary | General Education | 40% | 2 h (8:00–10:00) |
| Elementary | Professional Education | 60% | 3 h (11:00–14:00) |
| Elementary, with specialization | General Education / Professional Education / Specialization | 20% / 40% / 40% | as for Secondary |
| Secondary | General Education | 20% | 2 h (8:00–10:00) |
| Secondary | Professional Education | 40% | 3 h (11:00–14:00) |
| Secondary | Specialization (major) | 40% | 3.5 h (15:00–18:30) |

**Product impact:** Learner Setup (A07) must allow **Elementary with an optional specialization**. The earlier assumption was that only Secondary has majors.

## Item counts

**Source:** third-party review sites citing the PRC Table of Specifications. These counts are **not yet confirmed against a primary document.**

| Part | Items |
|---|---|
| General Education | 150. Board Resolution No. 11, s. 2025 sets 10 topics × 15 items. |
| Professional Education | 150 |
| Specialization | 150 for most majors. Mathematics is reported as 120. The TVTEd count is disputed (100 or 150). |

**Action:** get the Board resolutions and Tables of Specifications before an admin publishes a Mock Board Exam. Until then, the item counts in wireframes are labelled as sample data.

## Sources

- [PRC September 2025 LEPT exam program](https://www.prc.gov.ph/sites/default/files/Sept%20%20%202025%20lept%20exam%20program%20(prof%20teachers)final.pdf) (primary source for times and weights)
- [SuperTutor LET Secondary format guide](https://supertutor.ph/resources/blog/licensure-exams/let-secondary-2026-complete-guide/)
- [SchoolFinderPH LET 2026 guide](https://www.schoolfinderph.com/blog/let-guide-2026)
- [PrepPH LET coverage](https://prepph.com/blog/licensure-examination-for-teachers-board-exam-coverage)
