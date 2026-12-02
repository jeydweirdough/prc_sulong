import {
  Bell,
  CalendarDays,
  ClipboardList,
  CloudDownload,
  History,
  House,
  Medal,
  Settings,
  Target,
  TrendingUp,
  Trophy,
  User,
  Award,
  type LucideIcon,
} from "lucide-react";
import { TERMS } from "@/shared/content";

/** One navigation config drives the bottom nav, the icon rail and the sidebar. */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Path prefixes whose canonical parent is this item. */
  match: string[];
  /** false hides the item from the phone bottom bar (it stays in the rail and sidebar). */
  bottom?: boolean;
}

export const LEARNER_NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: House, match: ["/home"] },
  {
    href: "/calendar",
    label: "Calendar",
    icon: CalendarDays,
    match: ["/calendar"],
  },
  {
    href: "/exams",
    label: "Exams",
    icon: ClipboardList,
    match: ["/exams", "/attempts"],
  },
  {
    href: "/progress",
    label: "Progress",
    icon: TrendingUp,
    match: ["/progress"],
  },
  {
    href: "/rewards",
    label: "Rewards",
    icon: Medal,
    match: ["/rewards"],
    bottom: false,
  },
  {
    href: "/profile",
    label: "Profile",
    icon: User,
    match: ["/profile"],
    bottom: false,
  },
];

/**
 * Phone "More" sheet: everything the five bottom-bar slots can't hold. Grouped; order is the order shown.
 * Paths here make the More button read as active.
 */
export const MORE_NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "You",
    items: [
      {
        href: "/profile",
        label: TERMS.profile,
        icon: User,
        match: ["/profile"],
      },
      {
        href: "/home/notifications",
        label: TERMS.notifications,
        icon: Bell,
        match: ["/home/notifications"],
      },
      {
        href: "/profile/settings",
        label: TERMS.settings,
        icon: Settings,
        match: ["/profile/settings"],
      },
    ],
  },
  {
    title: "Rewards",
    items: [
      {
        href: "/rewards",
        label: TERMS.rewards,
        icon: Medal,
        match: ["/rewards"],
      },
      {
        href: "/rewards/achievements",
        label: TERMS.achievements,
        icon: Award,
        match: ["/rewards/achievements"],
      },
      {
        href: "/rewards/leaderboard",
        label: TERMS.leaderboard,
        icon: Trophy,
        match: ["/rewards/leaderboard"],
      },
    ],
  },
  {
    title: "Study",
    items: [
      {
        href: "/progress/goals",
        label: "Goals",
        icon: Target,
        match: ["/progress/goals"],
      },
      {
        href: "/progress/history",
        label: TERMS.examHistory,
        icon: History,
        match: ["/progress/history"],
      },
      {
        href: "/exams/offline",
        label: TERMS.offlineLibrary,
        icon: CloudDownload,
        match: ["/exams/offline"],
      },
    ],
  },
];

export function activeNav(
  pathname: string,
  items: NavItem[] = LEARNER_NAV,
): NavItem | undefined {
  return items.find((i) =>
    i.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)),
  );
}

interface RouteMeta {
  title: string;
  /** Canonical parent for Back on deep links. Root screens have none. */
  parent?: string;
}

const ROUTES: [RegExp, RouteMeta][] = [
  [/^\/home$/, { title: TERMS.overview }],
  [/^\/calendar$/, { title: "Calendar" }],
  [/^\/home\/notifications$/, { title: TERMS.notifications, parent: "/home" }],
  [/^\/exams$/, { title: "Exams" }],
  [/^\/exams\/practice$/, { title: TERMS.practice, parent: "/exams" }],
  [/^\/exams\/review$/, { title: TERMS.review, parent: "/exams" }],
  [/^\/exams\/offline$/, { title: TERMS.offlineLibrary, parent: "/exams" }],
  [
    /^\/exams\/(challenge|mock-board)$/,
    { title: TERMS.subjectSelection, parent: "/exams" },
  ],
  [
    /^\/exams\/practice\/[^/]+$/,
    { title: TERMS.examOverview, parent: "/exams/practice" },
  ],
  [
    /^\/exams\/challenge\/[^/]+$/,
    { title: TERMS.examOverview, parent: "/exams/challenge" },
  ],
  [
    /^\/exams\/mock-board\/[^/]+$/,
    { title: TERMS.examOverview, parent: "/exams/mock-board" },
  ],
  [/^\/exams\/[^/]+\/[^/]+$/, { title: TERMS.examOverview, parent: "/exams" }],
  [
    /^\/attempts\/[^/]+\/results$/,
    { title: TERMS.examResults, parent: "/progress/history" },
  ],
  [
    /^\/attempts\/[^/]+\/review$/,
    { title: TERMS.answerReview, parent: "/progress/history" },
  ],
  [/^\/progress$/, { title: TERMS.progress }],
  [/^\/progress\/history$/, { title: TERMS.examHistory, parent: "/progress" }],
  [/^\/progress\/goals$/, { title: "Goals", parent: "/progress" }],
  [/^\/rewards$/, { title: TERMS.rewards }],
  [
    /^\/rewards\/achievements$/,
    { title: TERMS.achievements, parent: "/rewards" },
  ],
  [
    /^\/rewards\/leaderboard$/,
    { title: TERMS.leaderboard, parent: "/rewards" },
  ],
  [/^\/profile$/, { title: TERMS.profile }],
  [/^\/profile\/settings$/, { title: TERMS.settings, parent: "/profile" }],
];

export function routeMeta(pathname: string): RouteMeta {
  return ROUTES.find(([re]) => re.test(pathname))?.[1] ?? { title: "Sulong" };
}
