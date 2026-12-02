/**
 * The single source for user-facing terminology, motivational messages and
 * status labels. Source of truth: docs/design/content-guidelines.md and
 * PRODUCT.md. Screens import from here; they never inline these strings.
 *
 * Rules enforced by content.test.ts:
 * - banned terms (player, battle, quest, ...) never appear;
 * - every motivational message is under 12 words;
 * - one message per context, never rotating.
 */
import type { ExamMode, FeedbackPolicy, SubjectKind } from "@sulong/contracts";

export const PRODUCT_NAME = "Sulong";
export const TAGLINE = "Prepare. Progress. Prevail.";
export const INDEPENDENCE_STATEMENT =
  "Sulong is an independent review platform, not affiliated with the PRC.";
export const READINESS_DISCLAIMER = "This is an estimate, not a prediction of your LET result.";
export const SAMPLE_DATA_LABEL = "Sample data for development. Not real learner results.";

/** Approved terminology (binding). Use these, never synonyms. */
export const TERMS = {
  learner: "Learner",
  overview: "Overview",
  examReadiness: "Exam Readiness",
  yourProgress: "Your Progress",
  recentExams: "Recent Exams",
  recommendedReview: "Recommended Review",
  resumeExam: "Resume Exam",
  examInProgress: "Exam in progress",
  estimatedRange: "estimated range",
  passingMark: "Passing mark",
  challenge: "Challenge",
  startExam: "Start Exam",
  examSelection: "Exam Selection",
  subjectSelection: "Subject Selection",
  examOverview: "Exam Overview",
  examination: "Examination",
  mockBoardExam: "Mock Board Exam",
  practice: "Practice",
  review: "Review",
  examResults: "Exam Results",
  answerReview: "Answer Review",
  dailyGoals: "Daily Goals",
  weeklyGoals: "Weekly Goals",
  xp: "XP",
  rewards: "Rewards",
  achievements: "Achievements",
  leaderboard: "Leaderboard",
  examHistory: "Exam History",
  analytics: "Performance Analytics",
  timesUp: "Time's Up",
  needsImprovement: "Needs Improvement",
  passed: "Passed",
  completed: "Completed",
  offlineLibrary: "Offline Library",
  notifications: "Notifications",
  settings: "Settings",
  profile: "Profile",
  progress: "Progress",
} as const;

/** Terms that must never appear in the UI (content-guidelines §1). */
export const BANNED_TERMS = [
  "player",
  "battle",
  "quest",
  "boss",
  "arena",
  "training grounds",
  "recovery mode",
  "game over",
  "defeated",
  "victory",
  "experience points",
  "reward center",
  "game history",
  "prc ready",
] as const;

/** One motivational message per context. Never rotating, never during an active exam. */
export const MESSAGES = {
  onboarding: "Your future begins with preparation.",
  signIn: "One step closer to your license.",
  overview: "Small progress is still progress.",
  examSelection: "Preparation builds confidence.",
  examOverview: "Trust what you've learned.",
  mockBoard: "Prepare with purpose. Perform with confidence.",
  examinationStart: "Stay focused. One question at a time.",
  passed: "Your preparation is paying off.",
  needsImprovement: "Every attempt is an opportunity to improve.",
  review: "Learn from yesterday. Improve today.",
  achievements: "Every milestone matters.",
  dailyGoals: "Consistency creates results.",
  leaderboard: "Compete with who you were yesterday.",
  rewards: "Your effort deserves recognition.",
  progress: "Progress, not perfection.",
} as const;

export type MessageContext = keyof typeof MESSAGES;

/** Loading screens: one fixed motivational line per context, plus a plain note on what is happening. */
export const LOADING = {
  app: { message: "Every review session moves you closer.", note: "Getting things ready…" },
  page: { message: "Keep going. You're building something lasting.", note: "Loading…" },
  exam: { message: "Take a breath. You've prepared for this.", note: "Opening your exam…" },
  results: { message: "Whatever the score, you showed up today.", note: "Checking your answers…" },
} as const;

export type LoadingContext = keyof typeof LOADING;

export function message(context: MessageContext): string {
  return MESSAGES[context];
}

export const MODE_LABEL: Record<ExamMode, string> = {
  practice: TERMS.practice,
  challenge: TERMS.challenge,
  mock_board: TERMS.mockBoardExam,
  review: TERMS.review,
};

/** Route slug per mode (IA §6 uses `mock-board`). */
export const MODE_SLUG: Record<ExamMode, string> = {
  practice: "practice",
  challenge: "challenge",
  mock_board: "mock-board",
  review: "review",
};

export function modeFromSlug(slug: string): ExamMode | null {
  const hit = (Object.entries(MODE_SLUG) as [ExamMode, string][]).find(([, s]) => s === slug);
  return hit ? hit[0] : null;
}

/** One-line mode descriptions (B02 §4). Copy, not rules. */
export const MODE_DESCRIPTION: Record<ExamMode, string> = {
  practice: "Learn at your own pace. See the answer after each question.",
  challenge: "Timed sets that build speed and accuracy.",
  mock_board: "One board exam part under real conditions.",
  review: "Revisit questions you missed, spaced over time.",
};

export const MODE_NEXT_STEP: Record<ExamMode, string> = {
  practice: "Choose a subject set",
  challenge: "Choose a subject",
  mock_board: "Choose an exam part",
  review: "Open your review set",
};

/** Feedback policy labels. The policy itself always comes from the API. */
export const FEEDBACK_LABEL: Record<FeedbackPolicy, string> = {
  immediate: "After each answer",
  end: "At the end",
  after_submit: "After submission",
};

export const FEEDBACK_SHORT: Record<FeedbackPolicy, string> = {
  immediate: "Instant feedback",
  end: "Score at the end",
  after_submit: "Results after submission",
};

export const SUBJECT_KIND_LABEL: Record<SubjectKind, string> = {
  gen_ed: "General Education",
  prof_ed: "Professional Education",
  specialization: "Specialization",
};

export const LEVEL_LABEL = { elementary: "Elementary", secondary: "Secondary" } as const;

export const GOAL_SIZE_LABEL = {
  light: "Light",
  standard: "Standard",
  intensive: "Intensive",
} as const;

export const GOAL_SIZE_DESCRIPTION = {
  light: "A few questions on busy days.",
  standard: "A steady daily session.",
  intensive: "Longer sessions as the exam nears.",
} as const;

export const STATUS = {
  passed: TERMS.passed,
  needsImprovement: TERMS.needsImprovement,
  completed: TERMS.completed,
  inProgress: TERMS.examInProgress,
  timesUp: TERMS.timesUp,
  done: "Done",
  locked: "Locked",
  earned: "Earned",
  unlocked: "Unlocked",
  recommended: "Recommended",
  waitingToSync: "Waiting to sync",
  synced: "Synced",
  belowFloor: "Below 50% floor",
} as const;

export const SAVE_STATUS = {
  saved: "Saved",
  saving: "Saving…",
  offline: "Saved offline",
  failed: "Not saved. Retrying",
} as const;

export const REASONS = {
  needsConnection: "Needs a connection",
  finishCurrent: "Finish your current exam first",
  afterFirstExam: "Available after your first exam",
  signUpOffline: "Sign up needs a connection.",
  signInOffline: "Sign in needs a connection.",
  challengesOffline: "Challenges need a connection.",
} as const;

export const ERRORS = {
  generic: "Something went wrong. Try again.",
  network: "We couldn't reach Sulong. Check your connection and try again.",
  overviewSection: (what: string) => `We couldn't load your ${what}.`,
  exams: "We couldn't load your exams. Check your connection and try again.",
  signIn: "Email or password is incorrect.",
  rateLimited: "Too many attempts. Wait a minute and try again.",
} as const;

export const ACTIONS = {
  tryAgain: "Try Again",
  startExam: TERMS.startExam,
  resumeExam: TERMS.resumeExam,
  chooseAnother: "Choose Another",
  viewResults: "View Results",
  practiceOffline: "Practice Offline",
  review: "Review",
  backToHome: "Back to Home",
  answerReview: TERMS.answerReview,
  submit: "Submit",
  next: "Next",
  previous: "Previous",
  markForReview: "Mark for Review",
  marked: "Marked",
  exit: "Exit",
  choose: "Choose",
  change: "Change",
  download: "Download",
  delete: "Delete",
  loadMore: "Load More",
  signIn: "Sign In",
  signUp: "Sign Up",
  signOut: "Sign Out",
  continue: "Continue",
  save: "Save",
  skip: "Skip",
} as const;

/** Greeting logic (content-guidelines §6). `hour` is Philippine local time. */
export function greeting(
  firstName: string,
  opts: { hour: number; firstVisit?: boolean; daysAway?: number },
): string {
  if (opts.firstVisit) return `Welcome, ${firstName}`;
  if ((opts.daysAway ?? 0) >= 7) return `Welcome back, ${firstName}`;
  const h = opts.hour;
  if (h >= 5 && h < 12) return `Good morning, ${firstName}`;
  if (h >= 12 && h < 18) return `Good afternoon, ${firstName}`;
  return `Good evening, ${firstName}`;
}

export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || displayName;
}

/** Onboarding panels (A02). */
export const ONBOARDING_PANELS = [
  {
    title: "Prepare for the LET",
    body: "Realistic exams, focused practice and honest progress, built for Filipino teacher candidates.",
  },
  {
    title: "Four ways to study",
    body: "Practice at your pace, time yourself in a Challenge, rehearse a Mock Board Exam and Review what you missed.",
  },
  {
    title: "Independent and honest",
    body: `${INDEPENDENCE_STATEMENT} Readiness is an estimate, never a guarantee.`,
  },
] as const;

/** Display labels for XP ledger events. Unknown events are humanized, never hidden. */
export const XP_EVENT_LABEL: Record<string, string> = {
  correct_answer: "Correct answers",
  practice_complete: "Practice complete",
  mock_pass: "Mock Board Exam passed",
  score_90_bonus: "Score of 90% or higher",
  daily_goal: "Daily Goals",
  weekly_goal: "Weekly Goals",
  subject_mastery: "Subject mastery",
};

export function xpEventLabel(event: string): string {
  if (XP_EVENT_LABEL[event]) return XP_EVENT_LABEL[event];
  if (!/_/.test(event)) return event;
  const s = event.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- admin portal (C01–C23)

/** Admin screen names (IA §4). Screens and breadcrumbs use these, never synonyms. */
export const ADMIN_TERMS = {
  portal: "Admin Portal",
  overview: TERMS.overview,
  users: "Users",
  learnerDetails: "Learner Details",
  subjects: "Subjects",
  topics: "Topics",
  competencies: "Competencies",
  questionBank: "Question Bank",
  questionEditor: "Question Editor",
  newQuestion: "New Question",
  questionImport: "Question Import",
  exams: "Exams",
  examBuilder: "Exam Builder",
  newExam: "New Exam",
  examSettings: "Exam Settings",
  examMonitoring: "Exam Monitoring",
  examResults: TERMS.examResults,
  attemptDetail: "Attempt Detail",
  reports: "Reports & Analytics",
  goals: "Goals",
  achievements: TERMS.achievements,
  rewards: TERMS.rewards,
  xpConfig: "XP Configuration",
  ranks: "Ranks",
  levels: "Levels",
  leaderboard: TERMS.leaderboard,
  announcements: "Announcements",
  auditLogs: "Audit Logs",
  settings: "System Settings",
} as const;

export const ADMIN_GROUPS = {
  content: "Content",
  learners: "Learners",
  motivation: "Motivation",
  system: "System",
} as const;

export const CONTENT_STATUS_LABEL = { draft: "Draft", published: "Published", archived: "Archived" } as const;
export const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
export const ROLE_LABEL = { learner: TERMS.learner, admin: "Admin" } as const;
export const USER_STATUS_LABEL = { active: "Active", suspended: "Suspended" } as const;
export const ATTEMPT_STATUS_LABEL = { in_progress: TERMS.examInProgress, submitted: "Submitted", expired: TERMS.timesUp } as const;
export const IMPORT_STATUS_LABEL = { valid: "Valid", warning: "Warning", error: "Error" } as const;
export const ATTEMPT_PERIOD_LABEL = { day: "Per day", week: "Per week", month: "Per month" } as const;
export const GOAL_PERIOD_LABEL = { daily: TERMS.dailyGoals, weekly: TERMS.weeklyGoals } as const;
export const GOAL_KIND_LABEL = {
  answer_questions: "Answer questions",
  review_incorrect: "Review incorrect answers",
  complete_practice: "Complete practice sets",
  complete_challenge: "Complete Challenges",
  complete_mock: "Complete Mock Board Exams",
  study_minutes: "Study minutes",
} as const;
export const CRITERIA_LABEL = {
  answers_total: "Questions answered",
  attempts_completed: "Exams completed",
  mock_passed: "Mock Board Exams passed",
  streak_days: "Streak days",
  score_at_least: "Score at least (%)",
  total_xp: "Total XP",
  level: "Level reached",
} as const;

/** The PRC passing rule, shown beside passing score and part floor (C11). */
export const PRC_RULE_NOTE = "PRC rule: 75% weighted average, no part below 50%";

export const ADMIN_FEEDBACK = {
  saved: "Saved.",
  created: "Created.",
  deleted: "Deleted.",
  published: "Published.",
  archived: "Archived.",
  unsaved: "You have unsaved changes. Leave without saving?",
  forbidden: "This area is for administrators. Your account does not have access.",
  loadFailed: (what: string) => `We couldn't load ${what}.`,
} as const;
