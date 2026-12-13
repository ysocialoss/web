import { useCallback, useEffect, useRef, useState, startTransition } from "react";
import { api, errorMessage, retryRequest, type BannerCrop, type Paint } from "@/lib/api";
import type { NavigationItem } from "@/lib/navigation-items";
import { setTranslationAvailable } from "@/lib/translation";
import { showRetryToast } from "@/lib/retry-toast";
import { toast } from "@/components/ui/toast-manager";
import { subscribeToLive } from "@/lib/live-events";
import { rememberSession } from "./session-hint";
import { clearRecentSearches } from "@/lib/search";
import { ApiError, AuthApi } from "@ysocialoss/shared";
import type { NamePaintPreference, Session, User } from "@/lib/shared-types";

function approvalWelcomeKey(userId: string) {
  return `approval-welcome:${userId}`;
}

function rememberPendingApproval(userId: string) {
  try {
    localStorage.setItem(approvalWelcomeKey(userId), "pending");
  } catch {
    // The live approval transition still works when storage is unavailable.
  }
}

function hasPendingApprovalWelcome(userId: string) {
  try {
    return localStorage.getItem(approvalWelcomeKey(userId)) === "pending";
  } catch {
    return false;
  }
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingNamePaintsFor, setSavingNamePaintsFor] = useState<string>();
  const [welcomeUserId, setWelcomeUserId] = useState<string>();
  useEffect(() => {
    setTranslationAvailable(
      !!session?.authenticated && !session.needsOnboarding && !session.pendingApproval && session.translation,
    );
  }, [session]);
  const sessionRevision = useRef(0);
  const reload = useCallback(async (signal?: AbortSignal, current?: {
    id: string;
    pendingApproval: boolean;
    bannedAt: string | null;
  }) => {
    const startedAt = sessionRevision.current;
    try {
      const result: Session = await AuthApi.session(signal);
      if (signal?.aborted || startedAt !== sessionRevision.current) return;
      if (
        !current ||
        !result.authenticated ||
        result.needsOnboarding ||
        result.pendingApproval !== current.pendingApproval ||
        (result.ban?.at ?? null) !== current.bannedAt ||
        result.user.id !== current.id
      ) {
        if (result.authenticated && !result.needsOnboarding) {
          const id = result.user.id;
          if (result.pendingApproval) rememberPendingApproval(id);
          else if (!result.ban && (
            (current?.id === id && current.pendingApproval) || hasPendingApprovalWelcome(id)
          )) setWelcomeUserId(id);
        }
        sessionRevision.current++;
        setSession(result);
      }
      setError("");
    } catch (error) {
      if (!signal?.aborted && startedAt === sessionRevision.current)
        setError(errorMessage(error));
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    // HTTP completes asynchronously; cleanup cancels stale responses.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    rememberSession(session);
  }, [session]);
  const bannedAt =
    session?.authenticated && !session.needsOnboarding ? session.ban?.at ?? null : null;
  const pendingUserId =
    session?.authenticated && !session.needsOnboarding && session.pendingApproval
      ? session.user.id
      : undefined;
  useEffect(() => {
    if (!pendingUserId) return;
    const controller = new AbortController();
    const check = () => void reload(controller.signal, { id: pendingUserId, pendingApproval: true, bannedAt });
    const stop = AuthApi.watchApproval((event) => {
      if (event !== "disconnected") check();
    }, check);
    return () => {
      stop();
      controller.abort();
    };
  }, [pendingUserId, bannedAt, reload]);
  const activeUserId =
    session?.authenticated && !session.needsOnboarding && !session.pendingApproval
      ? session.user.id
      : undefined;
  useEffect(() => {
    if (!activeUserId) return;
    const controller = new AbortController();
    const check = () => void reload(controller.signal, { id: activeUserId, pendingApproval: false, bannedAt });
    const unsubscribe = subscribeToLive({ onAccountChange: check, onResync: check });
    return () => { unsubscribe(); controller.abort(); };
  }, [activeUserId, bannedAt, reload]);
  async function act(operation: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await operation();
      await reload();
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }
  function logout() {
    const previous = session;
    clearRecentSearches();
    function send() {
      const startedAt = ++sessionRevision.current;
      setSession({ authenticated: false });
      setError("");
      void retryRequest(() => AuthApi.logout(), {
        context: "sign out",
        beforeRetry: async () => {
          if (startedAt !== sessionRevision.current)
            throw new ApiError(403, "retry_account_changed");
        },
      }).catch((error: unknown) => {
        if (startedAt === sessionRevision.current) setSession(previous);
        showRetryToast("Couldn't sign out", error, () => {
          if (startedAt === sessionRevision.current) send();
          else
            toast.add({
              type: "info",
              title: "Your account changed",
              description:
                "Use the account menu to sign out of the current account.",
            });
        });
      });
    }
    send();
    return true;
  }
  function updateAvatar(userId: string, avatarUrl: string) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated &&
      !current.needsOnboarding &&
      current.user.id === userId
        ? { ...current, avatarUrl, user: { ...current.user, avatarUrl } }
        : current,
    );
  }
  function updateNavigationItems(userId: string, items: NavigationItem[] | null) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated && !current.needsOnboarding && current.user.id === userId
        ? { ...current, user: { ...current.user, navigation: items } }
        : current,
    );
  }
  function updateFeedPersonalize(userId: string, feedPersonalize: boolean) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated && !current.needsOnboarding && current.user.id === userId
        ? { ...current, user: { ...current.user, feedPersonalize } }
        : current,
    );
  }
  function updateBanner(
    userId: string,
    bannerUrl: string | null,
    bannerCrop: BannerCrop | null,
  ) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated &&
      !current.needsOnboarding &&
      current.user.id === userId
        ? { ...current, user: { ...current.user, bannerUrl, bannerCrop } }
        : current,
    );
  }
  function updateProfile(
    userId: string,
    profile: Awaited<ReturnType<typeof api.updateProfile>>,
  ) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated &&
      !current.needsOnboarding &&
      current.user.id === userId
        ? {
            ...current,
            user: {
              ...current.user,
              handle: profile.handle,
              displayName: profile.displayName,
              pronouns: profile.pronouns,
            },
          }
        : current,
    );
  }
  function updatePaint(userId: string, paint: Paint | null) {
    sessionRevision.current++;
    setSession((current) =>
      current?.authenticated &&
      !current.needsOnboarding &&
      current.user.id === userId
        ? { ...current, user: { ...current.user, paint } }
        : current,
    );
  }
  async function setNamePaintPreference(userId: string, preference: NamePaintPreference, disabled: boolean) {
    const startedAt = sessionRevision.current;
    setSavingNamePaintsFor(userId);
    try {
      await (preference === "namePaintsDisabled"
        ? AuthApi.setNamePaintsDisabled(userId, disabled)
        : AuthApi.setNamePaintAnimationsDisabled(userId, disabled));
      if (sessionRevision.current === startedAt) sessionRevision.current++;
      setSession((current) =>
        current?.authenticated && !current.needsOnboarding && current.user.id === userId
          ? { ...current, user: { ...current.user, [preference]: disabled } }
          : current,
      );
    } finally {
      setSavingNamePaintsFor((current) => current === userId ? undefined : current);
    }
  }
  const showApprovalWelcome =
    session?.authenticated === true && !session.needsOnboarding &&
    !session.pendingApproval && !session.ban && session.user.id === welcomeUserId;

  return {
    updateNavigationItems,
    updateFeedPersonalize,
    updateProfile,
    updateBanner,
    updateAvatar,
    updatePaint,
    setNamePaintPreference,
    savingNamePaintsFor,
    session,
    error,
    busy,
    reload,
    showApprovalWelcome,
    dismissApprovalWelcome: () => {
      if (!welcomeUserId) return;
      try {
        localStorage.removeItem(approvalWelcomeKey(welcomeUserId));
      } catch {
        // Dismiss the dialog for this visit even when storage is unavailable.
      }
      setWelcomeUserId(undefined);
    },
    onboard: (
      handle: string,
      pronouns: string,
      displayName: string,
      after?: (userId: string) => Promise<void>,
    ) => act(async () => {
      const user: User = await AuthApi.onboard(handle, pronouns, displayName);
      rememberPendingApproval(user.id);
      await after?.(user.id);
    }),
    logout,
    discardSignup: async (then?: () => void) => {
      setBusy(true);
      setError("");
      try {
        await api.discardSignup();
      } catch (error) {
        setError(errorMessage(error));
        return false;
      } finally {
        setBusy(false);
      }
      clearRecentSearches();
      sessionRevision.current++;
      startTransition(() => {
        setSession({ authenticated: false });
        then?.();
      });
      return true;
    },
  };
}
export type AuthState = ReturnType<typeof useAuth>;
