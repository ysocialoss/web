import { useContext, useEffect, useSyncExternalStore } from "react";
import { ViewerIdContext } from "@/lib/viewer";
import { api, type PresenceStatus } from "./api";
import { useShownStatus } from "./presence";

const REFRESH_MS = 60_000;
const BATCH = 100;

const statuses = new Map<string, PresenceStatus | null>();
const watchers = new Map<string, number>();
const listeners = new Set<() => void>();
let interval: ReturnType<typeof setInterval> | undefined;
let queued: ReturnType<typeof setTimeout> | undefined;

function notify() {
  for (const listener of listeners) listener();
}

async function refresh() {
  const ids = [...watchers.keys()];
  let changed = false;
  for (let index = 0; index < ids.length; index += BATCH) {
    const batch = ids.slice(index, index + BATCH);
    try {
      const { statuses: next } = await api.presenceUsers(batch);
      for (const id of batch) {
        const status = next[id] ?? null;
        if (statuses.get(id) !== status) {
          statuses.set(id, status);
          changed = true;
        }
      }
    } catch {
      continue;
    }
  }
  if (changed) notify();
}

function queue() {
  if (queued !== undefined) return;
  queued = setTimeout(() => {
    queued = undefined;
    void refresh();
  }, 50);
}

const onVisible = () => {
  if (!document.hidden) void refresh();
};

function start() {
  interval = setInterval(() => {
    if (!document.hidden) void refresh();
  }, REFRESH_MS);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
}

function stop() {
  clearInterval(interval);
  interval = undefined;
  clearTimeout(queued);
  queued = undefined;
  document.removeEventListener("visibilitychange", onVisible);
  window.removeEventListener("focus", onVisible);
}

function watch(id: string) {
  const count = watchers.get(id) ?? 0;
  watchers.set(id, count + 1);
  if (count === 0) {
    if (watchers.size === 1) start();
    if (!statuses.has(id)) queue();
  }
  return () => {
    const left = (watchers.get(id) ?? 1) - 1;
    if (left > 0) {
      watchers.set(id, left);
      return;
    }
    watchers.delete(id);
    if (watchers.size === 0) stop();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUserStatus(userId: string): PresenceStatus | undefined {
  const viewerId = useContext(ViewerIdContext);
  const own = useShownStatus();
  const isViewer = userId === viewerId;
  useEffect(() => (isViewer ? undefined : watch(userId)), [userId, isViewer]);
  const other = useSyncExternalStore(subscribe, () => statuses.get(userId) ?? undefined, () => undefined);
  return isViewer ? own : other;
}
