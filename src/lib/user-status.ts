import { useContext, useEffect, useSyncExternalStore } from "react";
import { ViewerIdContext } from "@/lib/viewer";
import { api, type PresenceStatus } from "./api";
import { useShownStatus } from "./presence";

const REFRESH_MS = 60_000;
const BATCH = 100;

export type StatusScope = "chat" | undefined;

const statuses = new Map<string, PresenceStatus | null>();
const keyOf = (scope: StatusScope, id: string) => `${scope ?? "public"}:${id}`;
const watchers = new Map<string, number>();
const listeners = new Set<() => void>();
let interval: ReturnType<typeof setInterval> | undefined;
let queued: ReturnType<typeof setTimeout> | undefined;

function notify() {
  for (const listener of listeners) listener();
}

async function refresh() {
  let changed = false;
  for (const scope of [undefined, "chat"] as const) {
    const prefix = keyOf(scope, "");
    const ids = [...watchers.keys()].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
    for (let index = 0; index < ids.length; index += BATCH) {
      const batch = ids.slice(index, index + BATCH);
      try {
        const { statuses: next } = await api.presenceUsers(batch, scope);
        for (const id of batch) {
          const status = next[id] ?? null;
          const key = keyOf(scope, id);
          if (statuses.get(key) !== status) {
            statuses.set(key, status);
            changed = true;
          }
        }
      } catch {
        continue;
      }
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

function watch(key: string) {
  const count = watchers.get(key) ?? 0;
  watchers.set(key, count + 1);
  if (count === 0) {
    if (watchers.size === 1) start();
    if (!statuses.has(key)) queue();
  }
  return () => {
    const left = (watchers.get(key) ?? 1) - 1;
    if (left > 0) {
      watchers.set(key, left);
      return;
    }
    watchers.delete(key);
    if (watchers.size === 0) stop();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUserStatus(userId: string, scope?: StatusScope): PresenceStatus | undefined {
  const viewerId = useContext(ViewerIdContext);
  const own = useShownStatus();
  const isViewer = userId === viewerId;
  const key = keyOf(scope, userId);
  useEffect(() => (isViewer ? undefined : watch(key)), [key, isViewer]);
  const other = useSyncExternalStore(subscribe, () => statuses.get(key) ?? undefined, () => undefined);
  return isViewer ? own : other;
}
