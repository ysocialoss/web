import { useEffect, useRef, useSyncExternalStore } from "react";
import { api, type DmCall } from "@/lib/api";
import { startRinging, stopRinging, unlockRingtone } from "@/lib/ring-sound";
import { useVoiceChatSelector } from "@/lib/voice-chat";
import { subscribeDm } from "./dm-live";
import { sameCalls } from "./same-calls";

type CallUser = DmCall["participants"][number];
export type ChatCall = Omit<DmCall, "ringing" | "myRingMs"> & {
  ringing: { user: CallUser; until: number }[];
  myRingUntil: number | null;
};

let fetched: ChatCall[] = [];
let view: ChatCall[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function recompute() {
  clearTimeout(timer);
  const now = Date.now();
  const next = fetched.map((call) => ({
    ...call,
    ringing: call.ringing.filter((entry) => entry.until > now),
    myRingUntil: call.myRingUntil !== null && call.myRingUntil > now ? call.myRingUntil : null,
  }));
  const upcoming = next.flatMap((call) => [...call.ringing.map((entry) => entry.until), call.myRingUntil ?? 0]).filter((time) => time > now);
  if (upcoming.length) timer = setTimeout(recompute, Math.min(...upcoming) - now + 20);
  if (sameCalls(next, view)) return;
  view = next;
  for (const listener of listeners) listener();
}

function replace(calls: DmCall[]) {
  const now = Date.now();
  fetched = calls.map(({ ringing, myRingMs, ...call }) => ({
    ...call,
    ringing: ringing.map(({ user, ringMs }) => ({ user, until: now + ringMs })),
    myRingUntil: myRingMs === null ? null : now + myRingMs,
  }));
  recompute();
}

export function dropMyRing(conversationId: string) {
  fetched = fetched.map((call) => (call.conversationId === conversationId ? { ...call, myRingUntil: null } : call));
  recompute();
}

export function leaveCallLocally(conversationId: string, userId: string) {
  fetched = fetched.flatMap((call) => {
    if (call.conversationId !== conversationId) return [call];
    const participants = call.participants.filter((person) => person.id !== userId);
    return participants.length ? [{ ...call, participants }] : [];
  });
  recompute();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useChatCalls() {
  return useSyncExternalStore(subscribe, () => view, () => view);
}

export function useChatCall(conversationId: string | null | undefined) {
  return useSyncExternalStore(
    subscribe,
    () => (conversationId ? view.find((call) => call.conversationId === conversationId) : undefined),
    () => undefined,
  );
}

export function useChatCallSync(userId: string | null) {
  const joined = useVoiceChatSelector((session) => (session.status === "idle" || session.status === "ended" || session.status === "error" ? null : session.dmId));
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (previous.current && previous.current !== joined && userId) leaveCallLocally(previous.current, userId);
    previous.current = joined;
  }, [joined, userId]);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let busy = false;
    let again = false;
    const load = async () => {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        do {
          again = false;
          const { calls } = await api.dmCalls(controller.signal);
          if (!controller.signal.aborted) replace(calls);
        } while (again && !controller.signal.aborted);
      } catch {
        return;
      } finally {
        busy = false;
      }
    };
    const unsubscribe = subscribeDm(userId, (event) => {
      if (event.type === "ready" || event.type === "call") void load();
    });
    const poll = setInterval(() => {
      if (!document.hidden) void load();
    }, 30_000);
    return () => {
      controller.abort();
      clearInterval(poll);
      unsubscribe();
      fetched = [];
      recompute();
    };
  }, [userId]);
}

export function useIncomingRing() {
  const calls = useChatCalls();
  const joined = useVoiceChatSelector((session) => (session.status === "idle" || session.status === "ended" || session.status === "error" ? null : session.dmId));
  const ringing = calls.some((call) => call.myRingUntil !== null && call.conversationId !== joined);
  useEffect(() => unlockRingtone(), []);
  useEffect(() => {
    if (!ringing) return;
    startRinging();
    return stopRinging;
  }, [ringing]);
}
