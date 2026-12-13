import type { ComponentProps } from "react";
import { matchPath } from "react-router";
import { lazyRoute } from "@/lib/lazy-route";

export const GuestLanding = lazyRoute<
  ComponentProps<typeof import("@/features/landing/guest-landing").GuestLanding>
>(() => import("@/features/landing/guest-landing").then((m) => ({ default: m.GuestLanding })));

export const ProfilePage = lazyRoute<
  ComponentProps<typeof import("@/features/profile/profile").ProfilePage>
>(() => import("@/features/profile/profile").then((m) => ({ default: m.ProfilePage })));

export const Thread = lazyRoute<
  ComponentProps<typeof import("@/features/feed/thread").Thread>
>(() => import("@/features/feed/thread").then((m) => ({ default: m.Thread })));

export const TopicPage = lazyRoute<
  ComponentProps<typeof import("@/features/topics/topic-page").TopicPage>
>(() => import("@/features/topics/topic-page").then((m) => ({ default: m.TopicPage })));

export const SearchPage = lazyRoute<
  ComponentProps<typeof import("@/features/search/search-page").SearchPage>
>(() => import("@/features/search/search-page").then((m) => ({ default: m.SearchPage })));

export const SavedPage = lazyRoute<
  ComponentProps<typeof import("@/features/feed/saved-page").SavedPage>
>(() => import("@/features/feed/saved-page").then((m) => ({ default: m.SavedPage })));

export const SettingsPage = lazyRoute<
  ComponentProps<typeof import("@/features/settings/settings").SettingsPage>
>(() => import("@/features/settings/settings").then((m) => ({ default: m.SettingsPage })));

export const AccountSettingsModal = lazyRoute<
  ComponentProps<typeof import("@/features/settings/account-settings").AccountSettingsModal>
>(() =>
  import("@/features/settings/account-settings").then((m) => ({
    default: m.AccountSettingsModal,
  })),
);

export const MessagesPage = lazyRoute<
  ComponentProps<typeof import("@/features/dms/messages-page").MessagesPage>
>(() => import("@/features/dms/messages-page").then((m) => ({ default: m.MessagesPage })));

export const EventsPage = lazyRoute<Record<string, never>>(() => import("@/features/events/events-page").then((m) => ({ default: m.EventsPage })));

export const EventPage = lazyRoute<
  ComponentProps<typeof import("@/features/events/event-page").EventPage>
>(() => import("@/features/events/event-page").then((m) => ({ default: m.EventPage })));

const pages: { pattern: string; page: { preload: () => Promise<unknown> } }[] = [
  { pattern: "/messages/*", page: MessagesPage },
  { pattern: "/search", page: SearchPage },
  { pattern: "/saved", page: SavedPage },
  { pattern: "/posts/:id", page: Thread },
  { pattern: "/topics/:topic", page: TopicPage },
  { pattern: "/events", page: EventsPage },
  { pattern: "/events/:slug/*", page: EventPage },
  { pattern: "/settings/account", page: AccountSettingsModal },
  { pattern: "/asettings", page: SettingsPage },
  { pattern: "/profile", page: ProfilePage },
  { pattern: "/:handle", page: ProfilePage },
];

export function preloadRoute(path: string) {
  const pathname = path.split(/[?#]/)[0];
  for (const { pattern, page } of pages) {
    if (matchPath(pattern, pathname)) {
      void page.preload();
      return;
    }
  }
}

const heavyPages = new Set<unknown>([MessagesPage, AccountSettingsModal, SettingsPage]);

let warmed = false;

export function preloadRoutesWhenIdle() {
  if (warmed) return;
  warmed = true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const run = () => {
    for (const { page } of pages)
      if (!coarse || !heavyPages.has(page)) void page.preload();
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle.call(window, run, { timeout: 6000 });
  else window.setTimeout(run, 3000);
}

export const ImprintPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/imprint-page").then((m) => ({ default: m.ImprintPage })));
export const InvitePage = lazyRoute<
  ComponentProps<typeof import("@/features/invites/invite-page").InvitePage>
>(() => import("@/features/invites/invite-page").then((m) => ({ default: m.InvitePage })));
export const LoginPage = lazyRoute<Record<string, never>>(() => import("@/features/auth/login-page").then((m) => ({ default: m.LoginPage })));
export const OnboardingPage = lazyRoute<
  ComponentProps<typeof import("@/features/auth/onboarding-page").OnboardingPage>
>(() => import("@/features/auth/onboarding-page").then((m) => ({ default: m.OnboardingPage })));
export const PrivacyPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/privacy-page").then((m) => ({ default: m.PrivacyPage })));
export const TermsPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/terms-page").then((m) => ({ default: m.TermsPage })));
export const FeedExplainerPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/feed-page").then((m) => ({ default: m.FeedExplainerPage })));
export const ContactPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/contact-page").then((m) => ({ default: m.ContactPage })));
export const ReportPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/report-page").then((m) => ({ default: m.ReportPage })));
export const ReportStatusPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/report-page").then((m) => ({ default: m.ReportStatusPage })));
export const ModerationPage = lazyRoute<Record<string, never>>(() => import("@/features/legal/moderation-page").then((m) => ({ default: m.ModerationPage })));
