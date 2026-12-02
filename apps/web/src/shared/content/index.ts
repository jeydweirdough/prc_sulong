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

/** Learner progressive-disclosure labels (toggles, closed-card summaries). */
export const LEARNER_DISCLOSURE = {
  showExplanation: "Show explanation",
  hideExplanation: "Hide explanation",
  showParts: "Show parts breakdown",
  hideParts: "Hide parts breakdown",
  howCalculated: "How it's calculated",
  hideHowCalculated: "Hide how it's calculated",
  moreDetails: "More details",
  lessDetails: "Fewer details",
  readMore: "Read more",
  readLess: "Show less",
  moreTrack: "More about your track",
  lessTrack: "Hide track details",
  storage: "Storage on this device",
  hideStorage: "Hide storage",
  examRules: "Rules",
  rulesSummary: (n: number) => (n ? `${n} ${n === 1 ? "rule" : "rules"} · read before you start` : "No extra rules"),
} as const;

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
  showPassword: "Show password",
  hidePassword: "Hide password",
  changePassword: "Change Password",
} as const;

/** Password and account security copy (sign-up, reset, settings, admin account controls). */
export const ACCOUNT = {
  passwordHint: (min: number) => `At least ${min} characters.`,
  passwordTooShort: (min: number) => `Use at least ${min} characters.`,
  passwordsDontMatch: "Passwords don't match.",
  enterCurrentPassword: "Enter your current password.",
  sameAsCurrent: "Choose a password different from your current one.",
  currentPassword: "Current password",
  newPassword: "New password",
  confirmPassword: "Confirm password",
  confirmNewPassword: "Confirm new password",
  changePasswordTitle: "Password",
  changePasswordNote: "Changing your password signs you out on your other devices.",
  passwordChanged: "Password changed. Other devices were signed out.",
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
  account: "My Account",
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

/** C08 Question Import: the two import methods and the "Paste text" mode copy. */
export const IMPORT_TEXT_COPY = {
  modesLabel: "Import method",
  modeCsv: "Upload CSV",
  modeText: "Paste text",
  editorTitle: "Paste questions",
  editorLabel: "Questions in text format",
  editorHint: "One question per block: a settings line, then [q1] [ question ], choices like [ A: text ] with [correct_answer] after the right one, then Explanation, Hint, Tags and Source.",
  copyPrompt: "Copy AI prompt",
  copyPromptHint: "Paste the prompt into ChatGPT, Claude or Gemini with your document, then paste the answer here. It lists your real subject and topic codes.",
  promptCopied: "AI prompt copied. Paste it into your AI chat with your document.",
  promptCopiedNoCodes: "AI prompt copied, without subject and topic codes (they couldn't be loaded). Add the codes yourself.",
  promptCopyFailed: "Couldn't copy to the clipboard. Allow clipboard access and try again.",
  insertExample: "Insert example",
  clear: "Clear",
  confirmReplace: "Replace the text in the editor with the example?",
  previewTitle: "Preview",
  previewEmpty: "Your questions will appear here as you type.",
  issuesTitle: "Issues",
  issueJump: (line: number) => `Line ${line}`,
  summary: (ready: number, issues: number) =>
    `${ready} ${ready === 1 ? "question" : "questions"} ready · ${issues} ${issues === 1 ? "issue" : "issues"}`,
  needsFixes: "Needs fixes",
  ready: "Ready",
  correct: "Correct",
  explanation: "Explanation",
  hint: "Hint",
  check: "Check with server",
  checkHint: "Sends every question for the same checks as a CSV upload. Nothing is imported until you confirm.",
  noQuestions: "Paste at least one question first.",
  tooMany: (max: number) => `Send at most ${max.toLocaleString("en-PH")} questions at a time. Split the text.`,
  tooLarge: "This text is larger than 5 MB. Split it into smaller parts.",
  draftSaved: "Your text is kept in this browser tab until you import or clear it.",
} as const;

/** C07 Question Editor, Form | Text switch (one question in the import's text format). */
export const EDITOR_TEXT_COPY = {
  modesLabel: "Edit as",
  modeForm: "Form",
  modeText: "Text",
  editorLabel: "Question in text format",
  editorHint: "Write one question like a note: settings in brackets, then [q1] [ question ], choices like [ A: text ] with [correct_answer] after the right one, then Explanation, Hint, Tags and Source. The form updates as you type.",
  loading: "Loading subjects and topics…",
  synced: "Form updated from the text.",
  matches: "Same as the form. Edit the text and the form follows.",
  blocked: "The form keeps the last version that could be read. Fix the lines marked below.",
  incomplete: (n: number) => `Read into the form. ${n} ${n === 1 ? "thing is" : "things are"} still needed before you can save.`,
  previewTitle: "Preview",
  previewEmpty: "Your question will appear here as you type.",
  formatHelp: "Format help",
  formatHelpOpen: "Hide format help",
  formatHelpIntro: "A complete question. Subject and topic use the codes from Subjects and Topics. Add [competency: CODE] to the settings line to pick a competency.",
  copyPrompt: "Copy AI prompt",
  copyPromptHint: "Paste it into ChatGPT, Claude or Gemini with your notes, then paste the answer here.",
  fixBeforeSaving: "Fix these before saving:",
  fixListed: "Fix the problems listed under the text, then try again.",
  textHasIssues: "The text has issues the form can't read yet. Fix the lines marked in the preview, then save.",
  confirmLeaveText: "The text has issues, so the form still has the last version that could be read. Switch to Form anyway?",
} as const;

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

/** C03 Account controls on Learner Details (admin acting on someone else's account). */
export const ADMIN_ACCOUNT_CONTROLS = {
  title: "Account controls",
  setPassword: "Set new password",
  setPasswordNote: "They will be signed out everywhere and must use this password.",
  setPasswordConfirm: "Set password",
  setPasswordDone: "Password set. They were signed out everywhere.",
  sendReset: "Send password reset email",
  sendResetNote: (email: string) => `We'll email a reset link to ${email}.`,
  sendResetConfirm: "Send email",
  sendResetDone: "Reset email sent.",
  verifyEmail: "Mark email as verified",
  verifyEmailNote: (email: string) => `Only do this if you have confirmed ${email} belongs to this person.`,
  verifyEmailConfirm: "Mark as verified",
  verifyEmailDone: "Email marked as verified.",
  signOut: "Sign out everywhere",
  signOutNote: "Every session on every device ends. They can sign in again with their password.",
  signOutConfirm: "Sign out everywhere",
  signOutDone: "Signed out everywhere.",
} as const;
