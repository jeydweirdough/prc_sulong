/**
 * SAMPLE DATA FOR DEVELOPMENT ONLY.
 * Every name, score, topic, count, XP value and rule below is illustrative. None
 * of it is production data, a real LET statistic or a real pass rate. Exam rules
 * and XP values here stand in for what admins configure on the server.
 */
import type {
  Achievement,
  AttemptSummary,
  Choice,
  ExamDetail,
  ExamModeSummary,
  GoalProgress,
  NotificationItem,
  Readiness,
  Reward,
} from "@sulong/contracts";

export const SAMPLE = true;

const id = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, "0")}`;
export const mockId = id;

export const SPECIALIZATIONS = [
  { id: id(901), name: "English" },
  { id: id(902), name: "Mathematics" },
  { id: id(903), name: "Filipino" },
  { id: id(904), name: "Biological Science" },
  { id: id(905), name: "Social Studies" },
  { id: id(906), name: "Early Childhood Education" },
];

const baseAttempts = { limit: null, used: 0, period: null, resets_at: null } as const;

export const EXAMS: ExamDetail[] = [
  {
    id: id(101),
    title: "General Education Practice",
    mode: "practice",
    subject: { id: id(201), name: "General Education", kind: "gen_ed" },
    item_count: 20,
    duration_seconds: null,
    feedback: "immediate",
    hints_enabled: true,
    xp_hint: "+100 XP per set",
    attempts: { ...baseAttempts },
    available: true,
    unavailable_reason: null,
    downloadable: true,
    rules: ["Untimed. Take breaks whenever you need.", "See the answer and explanation after each question.", "Hints are available."],
    weighting_note: null,
  },
  {
    id: id(102),
    title: "Assessment of Learning Practice",
    mode: "practice",
    subject: { id: id(202), name: "Professional Education", kind: "prof_ed" },
    item_count: 15,
    duration_seconds: null,
    feedback: "immediate",
    hints_enabled: true,
    xp_hint: "+100 XP per set",
    attempts: { ...baseAttempts },
    available: true,
    unavailable_reason: null,
    downloadable: true,
    rules: ["Untimed. Take breaks whenever you need.", "See the answer and explanation after each question."],
    weighting_note: null,
  },
  {
    id: id(103),
    title: "English Literature Practice",
    mode: "practice",
    subject: { id: id(203), name: "Specialization: English", kind: "specialization" },
    item_count: 12,
    duration_seconds: null,
    feedback: "immediate",
    hints_enabled: false,
    xp_hint: "+100 XP per set",
    attempts: { ...baseAttempts },
    available: true,
    unavailable_reason: null,
    downloadable: true,
    rules: ["Untimed.", "See the answer and explanation after each question."],
    weighting_note: null,
  },
  {
    id: id(111),
    title: "Professional Education Challenge",
    mode: "challenge",
    subject: { id: id(202), name: "Professional Education", kind: "prof_ed" },
    item_count: 50,
    duration_seconds: 3600,
    feedback: "end",
    hints_enabled: false,
    xp_hint: "+10 XP per correct answer",
    attempts: { ...baseAttempts },
    available: true,
    unavailable_reason: null,
    downloadable: false,
    rules: [
      "60 minutes for 50 items. The timer runs on the server.",
      "Your score appears at the end.",
      "Closing the app does not stop the timer.",
    ],
    weighting_note: null,
  },
  {
    id: id(112),
    title: "General Education Challenge",
    mode: "challenge",
    subject: { id: id(201), name: "General Education", kind: "gen_ed" },
    item_count: 40,
    duration_seconds: 2700,
    feedback: "end",
    hints_enabled: false,
    xp_hint: "+10 XP per correct answer",
    attempts: { ...baseAttempts },
    available: true,
    unavailable_reason: null,
    downloadable: false,
    rules: ["45 minutes for 40 items.", "Your score appears at the end."],
    weighting_note: null,
  },
  {
    id: id(121),
    title: "Mock Board Exam · General Education",
    mode: "mock_board",
    subject: { id: id(201), name: "General Education", kind: "gen_ed" },
    item_count: 150,
    duration_seconds: 7200,
    feedback: "after_submit",
    hints_enabled: false,
    xp_hint: "+300 XP if passed",
    attempts: { limit: 3, used: 1, period: "month", resets_at: "2026-12-01T00:00:00Z" },
    available: true,
    unavailable_reason: null,
    downloadable: false,
    rules: [
      "2 hours for 150 items, as in the PRC program.",
      "No hints and no feedback until you submit.",
      "The timer keeps running if you leave. The server submits at the deadline.",
      "Pass at 75% with no part below 50%.",
    ],
    weighting_note: "General Education counts for 20% of the Secondary LET.",
  },
  {
    id: id(122),
    title: "Mock Board Exam · Professional Education",
    mode: "mock_board",
    subject: { id: id(202), name: "Professional Education", kind: "prof_ed" },
    item_count: 150,
    duration_seconds: 10800,
    feedback: "after_submit",
    hints_enabled: false,
    xp_hint: "+300 XP if passed",
    attempts: { limit: 3, used: 1, period: "month", resets_at: "2026-12-01T00:00:00Z" },
    available: true,
    unavailable_reason: null,
    downloadable: false,
    rules: ["3 hours for 150 items.", "No hints and no feedback until you submit.", "Pass at 75% with no part below 50%."],
    weighting_note: "Professional Education counts for 40% of the Secondary LET.",
  },
  {
    id: id(123),
    title: "Mock Board Exam · Specialization: English",
    mode: "mock_board",
    subject: { id: id(203), name: "Specialization: English", kind: "specialization" },
    item_count: 150,
    duration_seconds: 12600,
    feedback: "after_submit",
    hints_enabled: false,
    xp_hint: "+300 XP if passed",
    attempts: { limit: 3, used: 3, period: "month", resets_at: "2026-12-01T00:00:00Z" },
    available: false,
    unavailable_reason: "No attempts left. Next on Dec 1",
    downloadable: false,
    rules: ["3.5 hours for 150 items.", "No hints and no feedback until you submit."],
    weighting_note: "Specialization counts for 40% of the Secondary LET.",
  },
];

export const MODES: ExamModeSummary[] = [
  {
    mode: "practice",
    available: true,
    unavailable_reason: null,
    recommended: false,
    status_line: "3 sets downloaded",
    timing_label: "Untimed",
    xp_label: "+100 XP per set",
    attempts_label: "Unlimited",
    hints_label: "Available",
  },
  {
    mode: "challenge",
    available: true,
    unavailable_reason: null,
    recommended: true,
    status_line: null,
    timing_label: "Timed per set",
    xp_label: "+10 XP per correct answer",
    attempts_label: "Unlimited",
    hints_label: "None",
  },
  {
    mode: "mock_board",
    available: true,
    unavailable_reason: null,
    recommended: false,
    status_line: "2 of 3 left this month",
    timing_label: "Strict · 2 to 3.5 hours",
    xp_label: "+300 XP if passed",
    attempts_label: "2 of 3 left this month",
    hints_label: "None",
  },
  {
    mode: "review",
    available: true,
    unavailable_reason: null,
    recommended: false,
    status_line: "24 questions due today",
    timing_label: "Untimed",
    xp_label: "+10 XP per correct answer",
    attempts_label: "Unlimited",
    hints_label: "Available",
  },
];

const STEMS: { stem: string; choices: string[]; correct: number; explanation: string; hint: string; topic: string }[] = [
  {
    stem: "Which assessment is given before instruction to find out what learners already know?",
    choices: ["Summative assessment", "Diagnostic assessment", "Formative assessment", "Placement by age"],
    correct: 1,
    explanation: "Diagnostic assessment happens before teaching. It identifies prior knowledge and gaps so instruction can be planned.",
    hint: "Think about when it happens: before, during or after the lesson.",
    topic: "Assessment of Learning",
  },
  {
    stem: "A teacher asks learners to explain a concept in their own words. Which level of Bloom's revised taxonomy does this target?",
    choices: ["Remembering", "Understanding", "Evaluating", "Creating"],
    correct: 1,
    explanation: "Explaining in one's own words shows comprehension, which is the Understanding level.",
    hint: "Restating is more than recall but less than judging.",
    topic: "Principles of Teaching",
  },
  {
    stem: "Which law requires a licensure examination for teachers in the Philippines?",
    choices: ["RA 7836", "RA 10533", "RA 9155", "RA 4670"],
    correct: 0,
    explanation: "RA 7836, the Philippine Teachers Professionalization Act of 1994, established the LET.",
    hint: "It is the Teachers Professionalization Act.",
    topic: "The Teaching Profession",
  },
  {
    stem: "In a normal distribution, approximately what percent of scores fall within one standard deviation of the mean?",
    choices: ["34%", "50%", "68%", "95%"],
    correct: 2,
    explanation: "About 68% of scores lie within one standard deviation on either side of the mean.",
    hint: "It is a little over two thirds.",
    topic: "Assessment of Learning",
  },
  {
    stem: "Which of the following best describes scaffolding?",
    choices: [
      "Removing all support so learners struggle productively",
      "Temporary support that is gradually withdrawn as competence grows",
      "Grouping learners by ability for the whole year",
      "Giving the same task to every learner",
    ],
    correct: 1,
    explanation: "Scaffolding is temporary support matched to the learner's zone of proximal development, then faded.",
    hint: "Vygotsky's idea of support that fades.",
    topic: "Facilitating Learning",
  },
  {
    stem: "What is the main idea of a paragraph usually expressed in?",
    choices: ["The supporting detail", "The topic sentence", "The transition", "The concluding example"],
    correct: 1,
    explanation: "The topic sentence states the paragraph's main idea; the rest supports it.",
    hint: "It often comes first.",
    topic: "English",
  },
];

export function sampleItem(i: number) {
  const s = STEMS[i % STEMS.length];
  const keys = ["A", "B", "C", "D"];
  const choices: Choice[] = s.choices.map((text, k) => ({ key: keys[k], text }));
  return {
    stem: s.stem,
    choices,
    correct_key: keys[s.correct],
    explanation: s.explanation,
    hint: s.hint,
    topic: s.topic,
  };
}

export const WEEK = [
  { date: "2026-11-23", state: "studied" },
  { date: "2026-11-24", state: "studied" },
  { date: "2026-11-25", state: "rest" },
  { date: "2026-11-26", state: "studied" },
  { date: "2026-11-27", state: "studied" },
  { date: "2026-11-28", state: "studied" },
  { date: "2026-11-29", state: "today" },
] as const;

export const READINESS: Readiness = {
  locked: false,
  unlock_hint: null,
  estimate_low: 64,
  estimate_high: 70,
  passing_mark: 75,
  part_floor: 50,
  average_score: 68,
  change_pct: 4,
  evidence: { exams: 6, answers: 412 },
  parts: [
    { subject_kind: "gen_ed", weight: 20, estimate: 72, below_floor: false },
    { subject_kind: "prof_ed", weight: 40, estimate: 66, below_floor: false },
    { subject_kind: "specialization", weight: 40, estimate: 48, below_floor: true },
  ],
};

export const READINESS_LOCKED: Readiness = {
  locked: true,
  unlock_hint: "Take 1 Mock Board Exam to see your estimate. It uses your real results only.",
  estimate_low: null,
  estimate_high: null,
  passing_mark: 75,
  part_floor: 50,
  average_score: null,
  change_pct: null,
  evidence: { exams: 0, answers: 0 },
  parts: [],
};

export const DAILY_GOALS: GoalProgress[] = [
  { id: id(301), title: "Answer 20 questions", kind: "answer_questions", period: "daily", progress: 12, target: 20, xp: 50, completed: false },
  { id: id(302), title: "Review 10 incorrect answers", kind: "review_incorrect", period: "daily", progress: 10, target: 10, xp: 50, completed: true },
  { id: id(303), title: "Complete 1 Challenge", kind: "complete_challenge", period: "daily", progress: 0, target: 1, xp: 50, completed: false },
];

export const FIRST_GOALS: GoalProgress[] = [
  { id: id(311), title: "Complete Learner Setup", kind: "complete_practice", period: "daily", progress: 1, target: 1, xp: 0, completed: true },
  { id: id(312), title: "Answer 20 questions", kind: "answer_questions", period: "daily", progress: 0, target: 20, xp: 50, completed: false },
  { id: id(313), title: "Finish 1 Practice", kind: "complete_practice", period: "daily", progress: 0, target: 1, xp: 50, completed: false },
];

export const WEEKLY_GOALS: GoalProgress[] = [
  { id: id(321), title: "Answer 150 questions", kind: "answer_questions", period: "weekly", progress: 96, target: 150, xp: 200, completed: false },
  { id: id(322), title: "Complete 1 Mock Board Exam", kind: "complete_mock", period: "weekly", progress: 1, target: 1, xp: 200, completed: true },
  { id: id(323), title: "Study 180 minutes", kind: "study_minutes", period: "weekly", progress: 140, target: 180, xp: 150, completed: false },
];

export function recentAttempts(nowIso: string): AttemptSummary[] {
  const rows: [number, string, AttemptSummary["mode"], string, number | null, boolean | null, number, string][] = [
    [401, "Mock Board Exam · General Education", "mock_board", "General Education", 72, false, 150, "2026-11-27T12:30:00Z"],
    [402, "Professional Education Challenge", "challenge", "Professional Education", 84, true, 50, "2026-11-26T11:00:00Z"],
    [403, "English Literature Practice", "practice", "Specialization: English", 80, null, 30, "2026-11-25T10:00:00Z"],
    [404, "General Education Challenge", "challenge", "General Education", 70, false, 40, "2026-11-22T09:00:00Z"],
    [405, "Assessment of Learning Practice", "practice", "Professional Education", 67, null, 15, "2026-11-20T09:00:00Z"],
  ];
  const more = Array.from({ length: 30 }, (_, k) => [
    410 + k,
    k % 2 ? "General Education Practice" : "Professional Education Challenge",
    (k % 2 ? "practice" : "challenge") as AttemptSummary["mode"],
    k % 2 ? "General Education" : "Professional Education",
    60 + ((k * 7) % 35),
    k % 2 ? null : (60 + ((k * 7) % 35)) >= 75,
    k % 2 ? 20 : 50,
    new Date(Date.UTC(2026, 10, 18 - k, 9)).toISOString(),
  ]) as typeof rows;
  return [...rows, ...more].map(([n, title, mode, subject, score, passed, total, at]) => ({
    id: id(n),
    exam_id: id(101),
    exam_title: title,
    mode,
    subject,
    status: "submitted",
    score_pct: score,
    passed,
    answered: total,
    total,
    started_at: at,
    submitted_at: at,
    deadline_at: null,
    server_now: nowIso,
  }));
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: id(501), name: "First Step", description: "Finished your first session.", earned_at: "2026-11-02T10:00:00Z", requirement: "Complete any exam" },
  { id: id(502), name: "Steady Week", description: "Studied five days in one week.", earned_at: "2026-11-15T10:00:00Z", requirement: "Study 5 days in a week" },
  { id: id(503), name: "Board Ready Rehearsal", description: "Finished a full Mock Board Exam part.", earned_at: "2026-11-27T12:30:00Z", requirement: "Submit 1 Mock Board Exam" },
  { id: id(504), name: "Sharp Eye", description: "Scored 90% or higher on a Challenge.", earned_at: null, requirement: "Score 90% on any Challenge" },
  { id: id(505), name: "Topic Master", description: "Reached 85% accuracy in a topic.", earned_at: null, requirement: "85% accuracy across 40 answers in one topic" },
  { id: id(506), name: "Full Rehearsal", description: "Finished every Mock Board part for your track.", earned_at: null, requirement: "Submit each Mock Board Exam part once" },
];

export const REWARDS: Reward[] = [
  { id: id(601), name: "Focus theme", description: "A calmer exam background for night study.", unlocked: true, requirement: "Reach Level 5" },
  { id: id(602), name: "Study planner export", description: "Download your weekly plan as a PDF.", unlocked: true, requirement: "Reach Silver rank" },
  { id: id(603), name: "Extra practice set", description: "A bonus Professional Education set.", unlocked: false, requirement: "Reach Level 10" },
  { id: id(604), name: "Detailed topic report", description: "A printable topic mastery report.", unlocked: false, requirement: "Reach Gold rank" },
];

export const RANKS = [
  { name: "Recruit", min_xp: 0 },
  { name: "Bronze", min_xp: 1000 },
  { name: "Silver", min_xp: 2500 },
  { name: "Gold", min_xp: 5000 },
  { name: "Platinum", min_xp: 9000 },
];

export const NOTIFICATIONS: NotificationItem[] = [
  { id: id(701), kind: "reminder", title: "Mock Board attempts reset Dec 1", body: "Your monthly Mock Board Exam attempts reset on Dec 1.", created_at: "2026-11-29T08:00:00Z", read: false, link: "/exams/mock-board" },
  { id: id(702), kind: "reminder", title: "24 questions due for Review", body: "Questions you missed are ready to revisit today.", created_at: "2026-11-29T06:00:00Z", read: false, link: "/exams/review" },
  { id: id(703), kind: "reminder", title: "New practice set", body: "Assessment of Learning Practice is now available.", created_at: "2026-11-26T06:00:00Z", read: true, link: "/exams/practice" },
];
