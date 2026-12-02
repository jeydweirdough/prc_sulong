import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardList,
  FileClock,
  FileQuestion,
  Gift,
  LayoutDashboard,
  Megaphone,
  Settings,
  Target,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_GROUPS, ADMIN_TERMS } from "@/shared/content";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface AdminNavGroup {
  label: string | null;
  items: AdminNavItem[];
}

/** IA §4: Overview above four groups. One config drives the sidebar and the menu sheet. */
export const ADMIN_NAV: AdminNavGroup[] = [
  { label: null, items: [{ href: "/admin", label: ADMIN_TERMS.overview, icon: LayoutDashboard }] },
  {
    label: ADMIN_GROUPS.content,
    items: [
      { href: "/admin/subjects", label: ADMIN_TERMS.subjects, icon: BookOpen },
      { href: "/admin/questions", label: ADMIN_TERMS.questionBank, icon: FileQuestion },
      { href: "/admin/exams", label: ADMIN_TERMS.exams, icon: ClipboardList },
    ],
  },
  {
    label: ADMIN_GROUPS.learners,
    items: [
      { href: "/admin/users", label: ADMIN_TERMS.users, icon: Users },
      { href: "/admin/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: ADMIN_GROUPS.motivation,
    items: [
      { href: "/admin/goals", label: ADMIN_TERMS.goals, icon: Target },
      { href: "/admin/achievements", label: ADMIN_TERMS.achievements, icon: Award },
      { href: "/admin/rewards", label: ADMIN_TERMS.rewards, icon: Gift },
    ],
  },
  {
    label: ADMIN_GROUPS.system,
    items: [
      { href: "/admin/announcements", label: ADMIN_TERMS.announcements, icon: Megaphone },
      { href: "/admin/audit-logs", label: ADMIN_TERMS.auditLogs, icon: FileClock },
      { href: "/admin/settings", label: "Settings", icon: Settings },
      { href: "/admin/account", label: ADMIN_TERMS.account, icon: UserCog },
    ],
  },
];

export function activeAdminHref(pathname: string): string | undefined {
  const all = ADMIN_NAV.flatMap((g) => g.items);
  // Longest matching prefix wins; /admin matches only itself.
  return all
    .filter((i) => (i.href === "/admin" ? pathname === "/admin" : pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export interface Crumb {
  label: string;
  href?: string;
}

const Q = { label: ADMIN_TERMS.questionBank, href: "/admin/questions" };
const E = { label: ADMIN_TERMS.exams, href: "/admin/exams" };
const R = { label: ADMIN_TERMS.rewards, href: "/admin/rewards" };

/** Breadcrumb trails per route (the last crumb is the current page and has no link). */
const ROUTES: [RegExp, Crumb[]][] = [
  [/^\/admin$/, [{ label: ADMIN_TERMS.overview }]],
  [/^\/admin\/users$/, [{ label: ADMIN_TERMS.users }]],
  [/^\/admin\/users\/[^/]+$/, [{ label: ADMIN_TERMS.users, href: "/admin/users" }, { label: ADMIN_TERMS.learnerDetails }]],
  [/^\/admin\/subjects$/, [{ label: ADMIN_TERMS.subjects }]],
  [/^\/admin\/subjects\/[^/]+$/, [{ label: ADMIN_TERMS.subjects, href: "/admin/subjects" }, { label: ADMIN_TERMS.topics }]],
  [/^\/admin\/questions$/, [{ label: ADMIN_TERMS.questionBank }]],
  [/^\/admin\/questions\/new$/, [Q, { label: ADMIN_TERMS.newQuestion }]],
  [/^\/admin\/questions\/import$/, [Q, { label: ADMIN_TERMS.questionImport }]],
  [/^\/admin\/questions\/[^/]+$/, [Q, { label: ADMIN_TERMS.questionEditor }]],
  [/^\/admin\/exams$/, [{ label: ADMIN_TERMS.exams }]],
  [/^\/admin\/exams\/new$/, [E, { label: ADMIN_TERMS.examBuilder }]],
  [/^\/admin\/exams\/monitoring$/, [E, { label: ADMIN_TERMS.examMonitoring }]],
  [/^\/admin\/exams\/[^/]+\/results$/, [E, { label: ADMIN_TERMS.examResults }]],
  [/^\/admin\/exams\/[^/]+$/, [E, { label: ADMIN_TERMS.examSettings }]],
  [/^\/admin\/attempts\/[^/]+$/, [E, { label: ADMIN_TERMS.examMonitoring, href: "/admin/exams/monitoring" }, { label: ADMIN_TERMS.attemptDetail }]],
  [/^\/admin\/reports$/, [{ label: ADMIN_TERMS.reports }]],
  [/^\/admin\/goals$/, [{ label: ADMIN_TERMS.goals }]],
  [/^\/admin\/achievements$/, [{ label: ADMIN_TERMS.achievements }]],
  [/^\/admin\/rewards$/, [{ label: ADMIN_TERMS.rewards }]],
  [/^\/admin\/rewards\/xp$/, [R, { label: ADMIN_TERMS.xpConfig }]],
  [/^\/admin\/rewards\/ranks$/, [R, { label: ADMIN_TERMS.ranks }]],
  [/^\/admin\/rewards\/levels$/, [R, { label: ADMIN_TERMS.levels }]],
  [/^\/admin\/rewards\/leaderboard$/, [R, { label: ADMIN_TERMS.leaderboard }]],
  [/^\/admin\/announcements$/, [{ label: ADMIN_TERMS.announcements }]],
  [/^\/admin\/audit-logs$/, [{ label: ADMIN_TERMS.auditLogs }]],
  [/^\/admin\/settings$/, [{ label: ADMIN_TERMS.settings }]],
  [/^\/admin\/account$/, [{ label: ADMIN_TERMS.account }]],
];

export function adminCrumbs(pathname: string): Crumb[] {
  return ROUTES.find(([re]) => re.test(pathname))?.[1] ?? [{ label: ADMIN_TERMS.portal }];
}
