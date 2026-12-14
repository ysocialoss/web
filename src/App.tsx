import { refreshCelebrations } from "@/lib/celebrations";
import { AccountSettingsContext } from "@/features/settings/account-settings-context";
import { ViewerIdContext } from "@/lib/viewer";
import {
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  createBrowserRouter,
  RouterProvider,
  Link,
  matchPath,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
} from "react-router";
import { ArrowLeft, SearchX } from "lucide-react";
import { ComingSoonContent } from "@/components/coming-soon-content";
import { NavigationSidebar } from "@/components/layout/navigation-sidebar";
import { AccountSidebar } from "@/components/layout/account-sidebar";
import { TopBar } from "@/components/layout/top-bar";
import {
  MobileHeader,
  MobileNavigation,
} from "@/components/layout/mobile-navigation";
import { VoiceMiniPlayer } from "@/components/voice-mini-player";
import { stopVoice } from "@/lib/voice-playback";
import { leaveVoiceChat } from "@/lib/voice-chat";
import { VoiceChatFrame } from "@/components/voice-chat-frame";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { IconButtonTooltip, IconLink } from "@/components/ui/icon-button";
import { Feed } from "@/features/feed/feed";
import { TrendingTopicsStrip } from "@/components/account/trending-topics";
import { Account, ApprovalBanner } from "@/features/auth/account";
import { useSessionHint } from "@/features/auth/session-hint";
import { LoginPromptDialog } from "@/features/auth/login-prompt-dialog";
import { loginPageHref } from "@/features/auth/login-prompt";
import { useAuth, type AuthState } from "@/features/auth/use-auth";
import { setFeedTracking } from "@/features/feed/tracking/tracker";
import { usePageTitle } from "@/hooks/use-page-title";
import { useSearchShortcut } from "@/features/search/use-search-shortcut";
import { isTopicName, normalizeTopic } from "@/lib/topics";
import type { Session } from "@/lib/shared-types";

import { useFeed } from "@/features/feed/use-feed";
import { PostListSkeleton, ProfileSkeleton } from "@/components/loading-skeletons";
import { ConnectionBanner } from "@/components/connection-banner";
import { DynamicFavicon } from "@/components/dynamic-favicon";
import { StagingNotice } from "@/components/staging-notice";
import { cn } from "@/lib/utils";
import { anchorTarget, findScrollAnchor, recallScroll, rememberAnchor, rememberScroll } from "@/lib/scroll-memory";
import { readFollowingPosition } from "@/features/feed/following-position";
import { useGoBack } from "@/hooks/use-go-back";
import { NotificationsProvider } from "@/features/notifications/notifications-context";
import { NamePaintPreferencesContext } from "@/features/profile/paint-visibility";
import { DmUnreadProvider } from "@/features/dms/dm-unread";
import { usePresenceSync } from "@/lib/presence";
import { useChatCallSync, useIncomingRing } from "@/features/dms/dm-calls";
import { useMessageSound } from "@/features/dms/message-sound";
import { ActivityPage, NotificationsPage } from "@/features/notifications/notifications";
import { ChangelogDialog } from "@/features/changelog/changelog-dialog";
import { UpdateBanner } from "@/features/changelog/update-banner";
import { RecoveryBanner } from "@/features/dms/recovery-key";
import { AdventCalendar } from "@/features/advent/advent-calendar";
import { AdventGift } from "@/features/advent/advent-gift";
import {
  AccountSettingsModal,
  EventPage,
  EventsPage,
  MessagesPage,
  ProfilePage,
  SearchPage,
  SavedPage,
  SettingsPage,
  Thread,
  TopicPage,
  preloadRoutesWhenIdle,
  ImprintPage,
  InvitePage,
  PrivacyPage,
  TermsPage,
  FeedExplainerPage,
  ContactPage,
  ReportPage,
  ReportStatusPage,
  ModerationPage,
  GuestLanding,
  LoginPage,
  OnboardingPage,
} from "@/routes";
import { AppUpdatePrompt } from "@/features/updates/app-update";

const ANCHOR_DELAY_MS = 150;
const ANCHOR_WAIT_FRAMES = 60;
const SETTLE_FRAMES = 20;
const MAX_RESTORE_FRAMES = 180;

function AppRoot() {
  return (
    <TooltipProvider delay={250}>
      <IconButtonTooltip />
      <Toaster>
        <StagingNotice />
        <AppUpdatePrompt />
        <AppShell />
      </Toaster>
    </TooltipProvider>
  );
}

const router = createBrowserRouter([{ path: "*", element: <AppRoot /> }]);

export function App() {
  return <RouterProvider router={router} />;
}

function IncomingRing() {
  useIncomingRing();
  return null;
}

function AppShell() {
  const auth = useAuth();
  const viewer = auth.session?.authenticated && !auth.session.needsOnboarding
    ? auth.session.user
    : null;
  const viewerId = viewer?.id ?? null;
  const namePaintsDisabled = viewer?.namePaintsDisabled ?? false;
  const namePaintAnimationsDisabled = viewer?.namePaintAnimationsDisabled ?? false;
  const namePaintPreferences = useMemo(
    () => ({ namePaintsDisabled, namePaintAnimationsDisabled }),
    [namePaintsDisabled, namePaintAnimationsDisabled],
  );
  useSearchShortcut();
  const chatEnabled = !!auth.session?.authenticated && !auth.session.needsOnboarding && !auth.session.pendingApproval && !auth.session.ban;
  usePresenceSync(chatEnabled ? viewerId : null);
  useChatCallSync(chatEnabled ? viewerId : null);
  useMessageSound(chatEnabled ? viewerId : null, viewer?.handle ?? null);
  useEffect(() => stopVoice, [viewerId]);
  // A voice chat belongs to the account that joined it.
  useEffect(() => () => void leaveVoiceChat(), [viewerId]);
  const tracking = Boolean(
    viewer && auth.session?.authenticated && !auth.session.needsOnboarding &&
      !auth.session.pendingApproval && !auth.session.ban && viewer.feedPersonalize &&
      !auth.session.feedChoiceNeeded && auth.session.termsCurrent !== false,
  );
  useEffect(() => {
    setFeedTracking(tracking);
  }, [tracking]);
  const awaitingApproval = auth.session?.authenticated && !auth.session.needsOnboarding
    && auth.session.pendingApproval && !auth.session.ban;
  // State, not a ref: the section is recreated when the signed-in session
  // arrives, and the scroll listeners must follow the live element.
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [wordmarkReady, setWordmarkReady] = useState(false);
  const logoClickCount = useRef(0);
  const navigate = useNavigate();
  const { pathname, key: navigationKey } = useLocation();
  const [settingsRequest, setSettingsRequest] = useState<{
    navigationKey: string;
    trigger: HTMLButtonElement | null;
  } | null>(null);
  if (settingsRequest && settingsRequest.navigationKey !== navigationKey) {
    setSettingsRequest(null);
  }
  const settingsLink = matchPath("/settings/account", pathname) !== null;
  const settingsOpen = settingsLink || settingsRequest?.navigationKey === navigationKey;
  const profileHandle = matchPath("/:profileHandle", pathname)?.params
    .profileHandle;
  const messagesLayout = !!matchPath("/messages/*", pathname) &&
    (auth.session === null ? !auth.error :
      auth.session.authenticated && !auth.session.needsOnboarding && !auth.session.pendingApproval && !auth.session.ban);
  const threadView = messagesLayout && pathname.replace(/\/+$/, "") !== "/messages";
  const eventsLayout = matchPath("/events/*", pathname) !== null || pathname.replace(/\/+$/, "") === "/events";
  const sessionHint = useSessionHint(auth.session);
  const guestLanding = pathname === "/" &&
    (auth.session ? !auth.session.authenticated : !auth.error && sessionHint === null);
  const authPage = pathname === "/login" || pathname === "/onboarding" || matchPath("/invite/:code", pathname) !== null;
  const fullPage = guestLanding || authPage;
  const hideAccountSidebar =
    /^@[a-z0-9_]{3,32}$/.test(profileHandle ?? "") ||
    matchPath("/profile", pathname) !== null || messagesLayout;
  useEffect(() => {
    preloadRoutesWhenIdle();
  }, []);
  useEffect(() => {
    // Paint the base logo before enabling the tint on a direct Settings visit.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setWordmarkReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (pathname !== "/") logoClickCount.current = 0;
  }, [pathname]);

  function handleLogoClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      pathname !== "/" ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;

    logoClickCount.current += 1;
    if (logoClickCount.current === 3) {
      logoClickCount.current = 0;
      event.preventDefault();
      navigate("/asettings");
    } else if (
      logoClickCount.current === 2 &&
      window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    ) {
      event.currentTarget.animate(
        [0, -5, 5, -3, 3, 0].map((offset) => ({
          transform: `translateX(${offset}px)`,
        })),
        { duration: 360 },
      );
    }
  }
  const navigationType = useNavigationType();
  const activeKey = useRef(navigationKey);
  const previousPath = useRef<string | null>(null);
  const holdsFollowingPosition = useEffectEvent(() => readFollowingPosition(viewerId) !== null);
  useEffect(() => {
    if (!scroller) return;
    let timer: number | undefined;
    const anchor = () => {
      window.clearTimeout(timer);
      timer = undefined;
      rememberAnchor(activeKey.current, findScrollAnchor(scroller));
    };
    const onScroll = () => {
      rememberScroll(activeKey.current, scroller.scrollTop);
      window.clearTimeout(timer);
      timer = window.setTimeout(anchor, ANCHOR_DELAY_MS);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("pointerdown", anchor, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("pointerdown", anchor, { capture: true });
    };
  }, [scroller]);
  useLayoutEffect(() => {
    if (!scroller) return;
    activeKey.current = navigationKey;
    const before = previousPath.current;
    const arriving = before !== pathname;
    previousPath.current = pathname;
    const eventSlug = (path: string | null) => (path === null ? null : matchPath("/events/:slug/:tab?", path)?.params.slug ?? null);
    if (arriving && eventSlug(before) !== null && eventSlug(before) === eventSlug(pathname)) return;
    if (pathname === "/following" && arriving && holdsFollowingPosition()) return;
    const saved =
      navigationType === "POP" ? recallScroll(navigationKey) : undefined;
    if (saved === undefined) {
      scroller.scrollTo({
        top: 0,
        behavior:
          pathname === "/" &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "smooth"
            : "instant",
      });
      return;
    }
    // Content may still be loading: keep retrying until it is tall enough,
    // and give up as soon as the user scrolls themselves.
    const { anchor, top } = saved;
    let frame = 0;
    let steady = 0;
    let raf = 0;
    const attempt = () => {
      frame++;
      const anchored = anchor && anchorTarget(scroller, anchor);
      if (anchor && anchored === undefined && frame <= ANCHOR_WAIT_FRAMES) {
        raf = requestAnimationFrame(attempt);
        return;
      }
      const target = Math.round(anchored ?? top);
      if (Math.abs(scroller.scrollTop - target) >= 2) {
        scroller.scrollTop = target;
        steady = 0;
      } else steady++;
      const reached = Math.abs(scroller.scrollTop - target) < 2;
      const settled = anchored === undefined ? reached : steady >= SETTLE_FRAMES;
      if (settled || frame > MAX_RESTORE_FRAMES) return;
      raf = requestAnimationFrame(attempt);
    };
    const stop = () => cancelAnimationFrame(raf);
    attempt();
    scroller.addEventListener("wheel", stop, { once: true, passive: true });
    scroller.addEventListener("touchstart", stop, {
      once: true,
      passive: true,
    });
    return () => {
      stop();
      scroller.removeEventListener("wheel", stop);
      scroller.removeEventListener("touchstart", stop);
    };
  }, [scroller, pathname, navigationKey, navigationType]);
  useEffect(() => {
    void refreshCelebrations();
  }, [viewerId]);
  return (
    <NotificationsProvider
      key={viewerId ?? "anonymous"}
      userId={viewerId}
      canWrite={
        !!auth.session?.authenticated && !auth.session.needsOnboarding && !auth.session.pendingApproval && !auth.session.ban
      }
      holdPrompt={auth.showApprovalWelcome}
    >
     <DmUnreadProvider
      userId={viewerId}
      enabled={
        !!auth.session?.authenticated && !auth.session.needsOnboarding && !auth.session.pendingApproval && !auth.session.ban
      }
     >
      <ViewerIdContext.Provider value={viewerId}>
      <NamePaintPreferencesContext.Provider value={namePaintPreferences}>
      <AccountSettingsContext.Provider value={(trigger) => setSettingsRequest({ navigationKey, trigger })}>
      <DynamicFavicon />
      {settingsOpen && (
        <Suspense fallback={null}>
          <AccountSettingsModal
            auth={auth}
            returnFocus={settingsRequest?.trigger ?? null}
            onClose={() => {
              setSettingsRequest(null);
              if (settingsLink) void navigate("/", { replace: true });
            }}
          />
        </Suspense>
      )}
      <div
        className="group/app relative flex h-dvh min-h-0 flex-col"
        data-settings-page={
          wordmarkReady && matchPath("/asettings", pathname) ? "" : undefined
        }
      >
        {!threadView && !fullPage && <MobileHeader auth={auth} onLogoClick={handleLogoClick} />}
        {awaitingApproval && !authPage && <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-top))] shrink-0 md:hidden" />}
        {/* The mobile header floats over the page, so a visible banner must start below it. */}
        <div
          className={cn(
            "relative z-40 shrink-0",
            !threadView && !awaitingApproval && "max-md:has-[[data-top-banner]]:mt-[calc(4rem+env(safe-area-inset-top))]",
          )}
        >
          {!fullPage && <ConnectionBanner />}
          <UpdateBanner signedIn={Boolean(viewer)} />
          <RecoveryBanner signedIn={Boolean(viewer) && !awaitingApproval && !threadView} />
        </div>
        <ChangelogDialog />
        <AdventCalendar
          signedIn={
            !!auth.session?.authenticated && !auth.session.needsOnboarding && !auth.session.pendingApproval && !auth.session.ban
          }
          viewer={viewer}
        />
        {awaitingApproval && !authPage && <ApprovalBanner />}
        <main
          className={cn(
            "grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden md:divide-x md:divide-border",
            eventsLayout || fullPage
              ? "md:grid-cols-[minmax(0,1fr)] md:divide-x-0"
              : hideAccountSidebar
                ? "md:grid-cols-[4rem_minmax(0,1fr)] lg:grid-cols-[13rem_minmax(0,1fr)]"
                : "md:grid-cols-[4rem_minmax(0,1fr)_4rem] lg:grid-cols-[13rem_minmax(0,1fr)_22rem]",
          )}
        >
          {!eventsLayout && !fullPage && (
            <NavigationSidebar
              showAccount={hideAccountSidebar}
              auth={auth}
              onLogoClick={handleLogoClick}
            />
          )}
          <section
            ref={setScroller}
            aria-label="Main content"
            tabIndex={0}
            className={cn(
              fullPage
                ? "content-scroll min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain"
                : messagesLayout
                ? cn(
                    "flex min-h-0 min-w-0 flex-col overflow-hidden",
                    threadView
                      ? "max-md:pt-0 max-md:pb-0"
                      : "max-md:pt-[calc(4rem+env(safe-area-inset-top))] max-md:pb-[calc(4.5rem+env(safe-area-inset-bottom))] max-md:group-has-[[data-top-banner]]/app:pt-0!",
                  )
                : "content-scroll min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] has-[[data-skeleton-scroll-lock]]:overflow-y-hidden sm:px-10 sm:pt-6 md:pb-6 lg:px-12",
              !messagesLayout && !fullPage && (awaitingApproval ? "max-md:pt-3" : "max-md:pt-[calc(4.75rem+env(safe-area-inset-top))] max-md:group-has-[[data-top-banner]]/app:pt-3!"),
            )}
          >
            <Account auth={auth} />
            {eventsLayout && <TopBar auth={auth} onLogoClick={handleLogoClick} />}
            <Suspense fallback={<RouteFallback fullPage={fullPage} />}>
            <Routes>
              <Route
                path="/"
                element={
                  guestLanding ? (
                    <GuestHome session={auth.session} onLogoClick={handleLogoClick} />
                  ) : (
                    <HomeFeed session={auth.session} />
                  )
                }
              />
              <Route path="/following" element={<FollowingFeed session={auth.session} />} />
              <Route
                path="/posts/:id"
                element={<PostRoute session={auth.session} />}
              />
              <Route
                path="/topics/:topic"
                element={<TopicRoute session={auth.session} />}
              />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/events/:slug/:tab?" element={<EventRoute />} />
              <Route
                path="/:profileHandle"
                element={
                  <ProfileRoute
                    session={auth.session}
                    onAvatarSaved={auth.updateAvatar}
                    onBannerSaved={auth.updateBanner}
                    onProfileSaved={auth.updateProfile}
                    onPaintSaved={auth.updatePaint}
                  />
                }
              />
              <Route path="/profile" element={<MyProfileRoute auth={auth} />} />
              <Route path="/asettings" element={<SettingsPage auth={auth} />} />
              <Route
                path="/settings/account"
                element={<HomeFeed session={auth.session} />}
              />
              <Route
                path="/onboarding"
                element={<OnboardingRoute auth={auth} />}
              />
              <Route
                path="/login"
                element={<LoginRoute session={auth.session} />}
              />
              <Route
                path="/invite/:code"
                element={<InviteRoute session={auth.session} />}
              />
              <Route path="/messages/:conversationId?" element={<MessagesPage session={auth.session} sessionError={auth.error} />} />
              <Route path="/messages/devices" element={<MessagesPage session={auth.session} sessionError={auth.error} managingDevices />} />
              <Route
                path="/search"
                element={<SearchPage session={auth.session} />}
              />
              <Route
                path="/saved"
                element={<SavedPage session={auth.session} />}
              />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/report" element={<ReportPage />} />
              <Route path="/report/status/:token" element={<ReportStatusPage />} />
              <Route path="/moderation" element={<ModerationPage />} />
              <Route
                path="/bug"
                element={<ComingSoon title="Report a bug" />}
              />
              <Route path="/legal/privacy" element={<PrivacyPage />} />
              <Route path="/legal/terms" element={<TermsPage />} />
              <Route path="/legal/imprint" element={<ImprintPage />} />
              <Route path="/legal/feed" element={<FeedExplainerPage />} />
              <Route
                path="/settings/feed"
                element={<ComingSoon title="Feed preferences" />}
              />
              <Route
                path="/communities"
                element={<ComingSoon title="Communities" />}
              />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </section>
          {!hideAccountSidebar && !eventsLayout && !fullPage && <AccountSidebar auth={auth} />}
        </main>
        <VoiceMiniPlayer />
        <VoiceChatFrame viewerId={viewerId} />
        <IncomingRing />
        {!threadView && !fullPage && <MobileNavigation auth={auth} />}
        <LoginPromptDialog />
      </div>
      </AccountSettingsContext.Provider>
      </NamePaintPreferencesContext.Provider>
      </ViewerIdContext.Provider>
     </DmUnreadProvider>
    </NotificationsProvider>
  );
}

function RouteFallback({ fullPage }: { fullPage: boolean }) {
  const { pathname } = useLocation();
  if (fullPage) return null;
  if (/^\/@/.test(pathname) || pathname === "/profile") return <ProfileSkeleton />;
  if (pathname.startsWith("/messages")) return null;
  if (pathname === "/events" || pathname.startsWith("/events/")) return null;
  if (pathname.startsWith("/settings") || pathname === "/asettings") return null;
  return <PostListSkeleton />;
}

function HomeFeed({ session }: { session: Session | null }) {
  usePageTitle("Feed");
  return <HomeFeedList session={session} surface="latest" header={<TrendingTopicsStrip />} />;
}
function GuestHome({ session, onLogoClick }: { session: Session | null; onLogoClick: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  usePageTitle("Say why");
  return <GuestLanding session={session} onLogoClick={onLogoClick} />;
}
function FollowingFeed({ session }: { session: Session | null }) {
  usePageTitle("Following");
  if (session === null) return <PostListSkeleton />;
  if (!session.authenticated || session.needsOnboarding) return <Navigate to="/" replace />;
  return <HomeFeedList session={session} surface="following" header={<TrendingTopicsStrip />} />;
}
function HomeFeedList({
  session,
  surface,
  header,
}: {
  session: Session | null;
  surface: "latest" | "following";
  header: ReactNode;
}) {
  const feed = useFeed(session, undefined, true, undefined, undefined, undefined, surface);
  const { key: navigationKey } = useLocation();
  return (
    <Feed
      feed={feed}
      refreshKey={navigationKey}
      header={header}
      surface={surface}
      emptyMessage={surface === "following" ? "No posts from people you follow yet." : undefined}
      floater={feed.canPost && <AdventGift />}
    />
  );
}
function MyProfileRoute({ auth }: { auth: AuthState }) {
  usePageTitle("Profile");
  const { session } = auth;
  return session?.authenticated && !session.needsOnboarding ? (
    <Navigate to={`/@${session.user.handle}`} replace />
  ) : (
    <div className="mx-auto max-w-xl text-sm text-muted-foreground">
      {session === null && !auth.error ? (
        <ProfileSkeleton />
      ) : (
        "Sign in and choose your handle to view your profile."
      )}
    </div>
  );
}
function OnboardingRoute({ auth }: { auth: AuthState }) {
  const { session } = auth;
  if (session === null) return null;
  if (!session.authenticated) return <Navigate to={loginPageHref("join")} replace />;
  if (!session.needsOnboarding) return <Navigate to="/" replace />;
  return (
    <OnboardingPage
      auth={auth}
      suggestedHandle={session.suggestedHandle}
      suggestedDisplayName={session.suggestedDisplayName}
    />
  );
}
function LoginRoute({ session }: { session: Session | null }) {
  if (session?.authenticated)
    return <Navigate to={session.needsOnboarding ? "/onboarding" : "/"} replace />;
  return <LoginPage />;
}
function InviteRoute({ session }: { session: Session | null }) {
  const { code = "" } = useParams();
  return <InvitePage key={code} code={code} session={session} />;
}
function TopicRoute({ session }: { session: Session | null }) {
  const { topic = "" } = useParams();
  const name = normalizeTopic(topic);
  return isTopicName(name) ? (
    <TopicPage key={name} topic={name} session={session} />
  ) : (
    <NotFound />
  );
}
function EventRoute() {
  const { slug = "", tab } = useParams();
  return /^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) ? <EventPage key={slug} slug={slug} tab={tab} /> : <NotFound />;
}
function PostRoute({ session }: { session: Session | null }) {
  const { id = "" } = useParams();
  return <Thread key={id} id={id} session={session} />;
}
function ProfileRoute({
  session,
  onAvatarSaved,
  onBannerSaved,
  onProfileSaved,
  onPaintSaved,
}: {
  session: Session | null;
  onAvatarSaved: (userId: string, avatarUrl: string) => void;
  onBannerSaved: AuthState["updateBanner"];
  onProfileSaved: AuthState["updateProfile"];
  onPaintSaved: AuthState["updatePaint"];
}) {
  const { profileHandle = "" } = useParams();
  if (!/^@[a-z0-9_]{3,32}$/.test(profileHandle)) return <NotFound />;
  const handle = profileHandle.slice(1);
  return (
    <ProfilePage
      key={handle}
      handle={handle}
      session={session}
      onAvatarSaved={onAvatarSaved}
      onBannerSaved={onBannerSaved}
      onProfileSaved={onProfileSaved}
      onPaintSaved={onPaintSaved}
    />
  );
}
function ComingSoon({ title }: { title: string }) {
  usePageTitle(title);
  const goBack = useGoBack();
  return (
    <div className="mx-auto max-w-xl">
      <IconLink to="/" label="Back" onClick={goBack}>
        <ArrowLeft />
      </IconLink>
      <ComingSoonContent title={title} heading="h1" />
    </div>
  );
}
function NotFound() {
  usePageTitle("Page not found");
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 py-16 text-center">
      <SearchX className="size-9 text-muted-foreground" />
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted-foreground">
        This address doesn't lead to a page.
      </p>
      <Link to="/" className="text-sm underline underline-offset-4">
        Return to feed
      </Link>
    </div>
  );
}
export default App;
