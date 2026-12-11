import { useEffect, useSyncExternalStore } from "react";
import { subscribeDm } from "@/features/dms/dm-live";
import { api, errorMessage, type PresenceStatus } from "./api";

export const IDLE_AFTER_MS = 5 * 60_000;
export const HEARTBEAT_MS = 45_000;

type Snapshot = { preference: PresenceStatus; away: boolean; offline: boolean };

let snapshot: Snapshot = {
  preference: "online",
  away: false,
  offline: typeof navigator !== "undefined" && !navigator.onLine,
};
const listeners = new Set<() => void>();

function update(next: Partial<Snapshot>) {
  const merged = { ...snapshot, ...next };
  if (merged.preference === snapshot.preference && merged.away === snapshot.away && merged.offline === snapshot.offline) return;
  snapshot = merged;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function shownStatus({ preference, away, offline }: Snapshot): PresenceStatus {
  if (preference !== "online") return preference;
  if (offline) return "offline";
  return away ? "idle" : "online";
}

export function usePresencePreference() {
  return useSyncExternalStore(subscribe, () => snapshot.preference, () => "online" as const);
}

export function useShownStatus() {
  return useSyncExternalStore(subscribe, () => shownStatus(snapshot), () => "online" as const);
}

export function isDoNotDisturb() {
  return snapshot.preference === "dnd";
}

export function useDoNotDisturb() {
  return useSyncExternalStore(subscribe, isDoNotDisturb, () => false);
}

export async function setPresencePreference(status: PresenceStatus) {
  const previous = snapshot.preference;
  if (previous === status) return "";
  update({ preference: status });
  try {
    await api.setPresenceStatus(status);
    return "";
  } catch (error) {
    update({ preference: previous });
    return errorMessage(error);
  }
}

const isAway = () => document.hidden || !document.hasFocus();

export function usePresenceSync(userId: string | null) {
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      api.presenceStatus(controller.signal).then(({ status }) => update({ preference: status }), () => undefined);
    };
    const evaluate = () => {
      clearTimeout(timer);
      if (!isAway()) {
        update({ away: false });
        return;
      }
      timer = setTimeout(() => update({ away: true }), IDLE_AFTER_MS);
    };
    const connectivity = () => update({ offline: !navigator.onLine });
    let sentAway = snapshot.away;
    const beat = () => {
      sentAway = snapshot.away;
      api.presenceSeen(snapshot.away).catch(() => undefined);
    };
    const heartbeat = setInterval(beat, HEARTBEAT_MS);
    const unwatch = subscribe(() => {
      if (snapshot.away !== sentAway) beat();
    });
    beat();
    load();
    evaluate();
    connectivity();
    const unsubscribe = subscribeDm(userId, (event) => {
      if (event.type === "status") update({ preference: event.status });
      else if (event.type === "ready") load();
    });
    window.addEventListener("focus", evaluate);
    window.addEventListener("blur", evaluate);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    document.addEventListener("visibilitychange", evaluate);
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(heartbeat);
      unwatch();
      unsubscribe();
      window.removeEventListener("focus", evaluate);
      window.removeEventListener("blur", evaluate);
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      document.removeEventListener("visibilitychange", evaluate);
      update({ preference: "online", away: false });
    };
  }, [userId]);
}
