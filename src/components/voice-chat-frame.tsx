import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { AnimatePresence, animate, useMotionValue } from "motion/react";
import * as m from "motion/react-m";
import NumberFlow from "@number-flow/react";
import { ChevronUp, HeadphoneOff, Headphones, Mic, MicOff, PhoneOff, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { setVoiceChatLarge } from "@/lib/voice-chat-ui";
import { SpeakerAvatar } from "./speaker-avatar";
import { PersonBadges, PersonPopover } from "./voice-chat-person";
import {
  dismissVoiceChat,
  enableVoiceChatAudio,
  endVoiceChat,
  leaveVoiceChat,
  kickVotesNeeded,
  toggleVoiceChatDeafen,
  toggleVoiceChatMute,
  useVoiceChat,
  type VoiceChatSession,
} from "@/lib/voice-chat";

const spring = { type: "spring", stiffness: 390, damping: 34 } as const;
const AUTO_COMPACT_MS = 5000;
const SCROLL_DOWN_PX = 24;
const COMPACT_SIZE = 48;
const EDGE_MARGIN = 12;
const HOME_SNAP_PX = 72;
const isActive = (status: VoiceChatSession["status"]) =>
  status === "connecting" || status === "live" || status === "reconnecting";

function statusLine(chat: VoiceChatSession) {
  switch (chat.status) {
    case "connecting":
      return "Connecting…";
    case "reconnecting":
      return "Reconnecting…";
    case "ended":
      return "Voice chat ended";
    case "error":
      return chat.error || "Disconnected";
    default:
      return null;
  }
}

/**
 * While in a voice chat, a soft green glow frames the whole app and a floating bar holds
 * the controls. Mounted once in the app shell, outside the routes, so navigating never
 * unmounts it.
 */
export function VoiceChatFrame({ viewerId }: { viewerId: string | null }) {
  const chat = useVoiceChat();
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState({ postId: chat.postId, compact: false, interacted: false });
  const barRef = useRef<HTMLDivElement>(null);
  const current = view.postId === chat.postId ? view : { postId: chat.postId, compact: false, interacted: false };
  const active = isActive(chat.status);
  const compact = current.compact && active;
  const update = (patch: Partial<typeof view>) =>
    setView((previous) => {
      const base = previous.postId === chat.postId ? previous : { postId: chat.postId, compact: false, interacted: false };
      const next = { ...base, ...patch };
      return next.postId === previous.postId && next.compact === previous.compact && next.interacted === previous.interacted
        ? previous
        : next;
    });
  const shrink = () => {
    setExpanded(false);
    update({ compact: true });
  };
  const toggleSize = () => {
    if (compact) update({ compact: false, interacted: true });
    else {
      setExpanded(false);
      update({ compact: true, interacted: true });
    }
  };
  const shrinkRef = useRef(shrink);
  useEffect(() => {
    shrinkRef.current = shrink;
  });

  useEffect(() => {
    if (chat.status !== "live" || current.compact || current.interacted) return;
    const timer = window.setTimeout(() => shrinkRef.current(), AUTO_COMPACT_MS);
    return () => window.clearTimeout(timer);
  }, [chat.status, chat.postId, current.compact, current.interacted]);

  useEffect(() => {
    if (!active) return;
    const tops = new WeakMap<EventTarget, number>();
    let travelled = 0;
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && barRef.current?.contains(target)) return;
      if (target instanceof HTMLTextAreaElement) return;
      const top =
        target instanceof Document
          ? (document.scrollingElement?.scrollTop ?? 0)
          : target instanceof HTMLElement
            ? target.scrollTop
            : null;
      if (top === null || !target) return;
      const before = tops.get(target) ?? top;
      tops.set(target, top);
      if (top <= before) {
        travelled = 0;
        return;
      }
      travelled += top - before;
      if (travelled >= SCROLL_DOWN_PX) {
        travelled = 0;
        shrinkRef.current();
      }
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, [active]);

  const large = chat.status !== "idle" && !compact;
  useEffect(() => {
    setVoiceChatLarge(large);
    return () => setVoiceChatLarge(false);
  }, [large]);
  const markInteracted = () => {
    if (!current.interacted) update({ interacted: true });
  };
  const me = chat.people.find((person) => person.local);
  const silenced = chat.muted || chat.deafened || chat.hostMuted;
  const shown = chat.status !== "idle";
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const dragged = useRef(false);
  const compactPos = useRef({ x: 0, y: 0 });
  const [reading, setReading] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    const target = compact ? compactPos.current : { x: 0, y: 0 };
    const moveX = animate(x, target.x, spring);
    const moveY = animate(y, target.y, spring);
    return () => {
      moveX.stop();
      moveY.stop();
    };
  }, [compact, x, y]);
  useEffect(() => {
    const measure = () => {
      const section = document.querySelector("main > section");
      if (!section) return setReading(null);
      const rect = section.getBoundingClientRect();
      setReading((previous) =>
        previous && previous.left === Math.round(rect.left) && previous.width === Math.round(rect.width)
          ? previous
          : { left: Math.round(rect.left), width: Math.round(rect.width) },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    const section = document.querySelector("main > section");
    if (section) observer.observe(section);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [shown]);
  const dragOrigin = useRef<{ px: number; py: number; x: number; y: number; left: number; top: number } | null>(null);
  function restingBox() {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { left: rect.left - x.get(), top: rect.top - y.get() };
  }
  function startDrag(event: PointerEvent<HTMLElement>) {
    if (!compact || event.button !== 0) return;
    const box = restingBox();
    if (!box) return;
    dragOrigin.current = { px: event.clientX, py: event.clientY, x: x.get(), y: y.get(), ...box };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: PointerEvent<HTMLElement>) {
    const origin = dragOrigin.current;
    if (!origin) return;
    const dx = event.clientX - origin.px;
    const dy = event.clientY - origin.py;
    if (!dragged.current && Math.hypot(dx, dy) < 4) return;
    dragged.current = true;
    const minX = EDGE_MARGIN - origin.left;
    const maxX = window.innerWidth - COMPACT_SIZE - EDGE_MARGIN - origin.left;
    const minY = EDGE_MARGIN - origin.top;
    const maxY = window.innerHeight - COMPACT_SIZE - EDGE_MARGIN - origin.top;
    x.set(Math.min(Math.max(origin.x + dx, minX), maxX));
    y.set(Math.min(Math.max(origin.y + dy, minY), maxY));
  }
  function endDrag() {
    if (!dragOrigin.current) return;
    dragOrigin.current = null;
    if (dragged.current) snapToEdge();
  }
  function snapToEdge() {
    const box = restingBox();
    if (!box) return;
    const near = Math.hypot(x.get(), y.get()) < HOME_SNAP_PX;
    let next = { x: 0, y: 0 };
    if (!near) {
      const left = box.left + x.get();
      const top = box.top + y.get();
      const edgeLeft =
        left + COMPACT_SIZE / 2 < window.innerWidth / 2
          ? EDGE_MARGIN
          : window.innerWidth - COMPACT_SIZE - EDGE_MARGIN;
      const edgeTop = Math.min(Math.max(top, EDGE_MARGIN), window.innerHeight - COMPACT_SIZE - EDGE_MARGIN);
      next = { x: edgeLeft - box.left, y: edgeTop - box.top };
    }
    compactPos.current = next;
    void animate(x, next.x, spring);
    void animate(y, next.y, spring);
  }
  const settleRef = useRef({ snap: snapToEdge, compact });
  useEffect(() => {
    settleRef.current = { snap: snapToEdge, compact };
  });
  useEffect(() => {
    if (!settleRef.current.compact || (compactPos.current.x === 0 && compactPos.current.y === 0)) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => settleRef.current.snap());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [reading]);
  const host = viewerId !== null && chat.hostId === viewerId;
  const meTalking = Boolean(me?.speaking) && !silenced;
  const waiting = chat.status === "connecting" || chat.status === "reconnecting";
  const status = statusLine(chat);
  const kickNeeded = kickVotesNeeded(chat.people.length);

  return (
    <>
      <div
        style={reading ? { left: reading.left, width: reading.width, right: "auto" } : undefined}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[45] flex justify-center px-4 md:bottom-6"
      >
        <AnimatePresence onExitComplete={() => setExpanded(false)}>
          {shown && (
            <m.div
              key="voice-chat-bar"
              role="region"
              aria-label="Voice chat"
              data-voice-chat-bar={chat.status}
              data-people={chat.people.length}
              ref={barRef}
              onPointerDownCapture={() => {
                dragged.current = false;
                markInteracted();
              }}
              onKeyDownCapture={markInteracted}
              style={{ x, y }}
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClick={() => {
                if (!compact) return;
                if (dragged.current) {
                  dragged.current = false;
                  return;
                }
                toggleSize();
              }}
              initial={{ opacity: 0, scale: 0.96, width: "100%", height: "auto", borderRadius: 16 }}
              animate={{
                opacity: 1,
                scale: 1,
                width: compact ? 48 : "100%",
                height: compact ? 48 : "auto",
                borderRadius: compact ? 14.4 : 16,
              }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={spring}
              className={cn(
                "pointer-events-auto relative max-w-sm text-card-foreground",
                compact ? "cursor-grab touch-none bg-transparent [corner-shape:squircle] active:cursor-grabbing" : "border bg-card/95 shadow-lg backdrop-blur-xl",
              )}
            >
              <div className="relative overflow-hidden rounded-[inherit] [corner-shape:inherit]">
              <AnimatePresence initial={false} mode="popLayout">
                {compact ? (
                  <m.div
                    key="compact"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="size-12"
                  >
                    <button
                      type="button"
                      aria-label="Show voice chat controls"
                      data-voice-chat-compact={silenced ? "silenced" : "open"}
                      className="relative grid size-12 place-items-center rounded-[30%] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {me ? (
                        <SpeakerAvatar
                          person={me}
                          className={cn(
                            "size-12 scale-100 ring-0",
                            silenced && "after:border-2 after:border-red-500 after:mix-blend-normal dark:after:mix-blend-normal",
                            meTalking && "after:border-2 after:border-green-500 after:mix-blend-normal dark:after:mix-blend-normal",
                          )}
                        />
                      ) : (
                        <Mic className="size-5 text-muted-foreground" aria-hidden="true" />
                      )}
                    </button>
                  </m.div>
                ) : (
                  <m.div
                    key="large"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="w-[min(24rem,calc(100vw-2rem))]"
                  >
              <AnimatePresence initial={false}>
                {expanded && active && (
                  <m.div
                    key="people"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={spring}
                    className="overflow-hidden"
                  >
                    <ul aria-label="In this voice chat" className="max-h-64 space-y-0.5 overflow-y-auto overscroll-contain p-2">
                      {chat.people.map((person) => (
                        <li key={person.id}>
                          <PersonPopover person={person} chat={chat} host={host}>
                            <button
                              type="button"
                              data-voice-chat-person={person.id}
                              className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none transition-[background-color,scale] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] data-[popup-open]:bg-muted motion-reduce:transition-none"
                            >
                              <SpeakerAvatar person={person} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                  {person.local ? "You" : person.name}
                                  {person.id === chat.hostId && (
                                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">Host</span>
                                  )}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {person.kickVoters.length > 0 && kickNeeded !== null ? (
                                    <span className="text-destructive">
                                      Vote to kick · {person.kickVoters.length}/{kickNeeded}
                                    </span>
                                  ) : !person.local && (person.volume !== 1 && !person.mutedForMe) ? (
                                    `Volume ${Math.round(person.volume * 100)}%`
                                  ) : (
                                    person.handle && `@${person.handle}`
                                  )}
                                </span>
                              </span>
                              <PersonBadges person={person} />
                            </button>
                          </PersonPopover>
                        </li>
                      ))}
                    </ul>
                    {host && (
                      <div className="px-3 pb-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          className="w-full rounded-full"
                          onClick={() => void endVoiceChat()}
                        >
                          End voice chat for everyone
                        </Button>
                      </div>
                    )}
                    <div className="mx-3 border-t" />
                  </m.div>
                )}
              </AnimatePresence>
              <div className="flex items-center gap-2 py-2 pr-2 pl-3">
                <button
                  type="button"
                  aria-label="Minimize voice chat"
                  disabled={!active}
                  onClick={toggleSize}
                  className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex shrink-0 -space-x-2">
                    {chat.people.slice(0, 3).map((person) => (
                      <SpeakerAvatar key={person.id} person={person} className="size-7" />
                    ))}
                    {!chat.people.length && (
                      <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                        {waiting ? <Spinner className="size-3.5" /> : <Mic className="size-3.5" aria-hidden="true" />}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded ? "Hide people in the voice chat" : "Show people in the voice chat"}
                  disabled={!active}
                  onClick={() => setExpanded((open) => !open)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{chat.title || "Voice chat"}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
                      {chat.status === "live" ? (
                        <>
                          <span className="truncate">
                            <NumberFlow value={chat.people.length} /> in vc
                            {chat.deafened ? " · You're deafened" : chat.hostMuted ? " · Muted by host" : chat.muted && " · You're muted"}
                          </span>
                        </>
                      ) : (
                        <span className={cn("truncate", chat.status === "error" && "text-destructive")}>{status}</span>
                      )}
                    </span>
                  </span>
                  {active && (
                    <ChevronUp
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
                        expanded && "rotate-180",
                      )}
                    />
                  )}
                </button>
                {chat.audioBlocked && active && (
                  <IconButton
                    label="Turn on voice chat audio"
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="rounded-full"
                    onClick={() => void enableVoiceChatAudio()}
                  >
                    <Volume2 />
                  </IconButton>
                )}
                {active ? (
                  <>
                    <IconButton
                      label={chat.muted ? "Unmute" : "Mute"}
                      type="button"
                      variant="secondary"
                      size="icon-sm"
                      aria-pressed={chat.muted}
                      disabled={chat.status !== "live"}
                      className={cn(
                        "rounded-full",
                        chat.muted
                          ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                          : "bg-foreground/10 hover:bg-foreground/15",
                      )}
                      onClick={() => void toggleVoiceChatMute()}
                    >
                      {chat.muted ? <MicOff /> : <Mic />}
                    </IconButton>
                    <IconButton
                      label={chat.deafened ? "Undeafen" : "Deafen"}
                      type="button"
                      variant="secondary"
                      size="icon-sm"
                      aria-pressed={chat.deafened}
                      disabled={chat.status !== "live"}
                      className={cn(
                        "rounded-full",
                        chat.deafened
                          ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                          : "bg-foreground/10 hover:bg-foreground/15",
                      )}
                      onClick={() => void toggleVoiceChatDeafen()}
                    >
                      {chat.deafened ? <HeadphoneOff /> : <Headphones />}
                    </IconButton>
                    <IconButton
                      label="Leave voice chat"
                      type="button"
                      variant="destructive"
                      size="icon-sm"
                      className="rounded-full"
                      onClick={() => void leaveVoiceChat()}
                    >
                      <PhoneOff />
                    </IconButton>
                  </>
                ) : (
                  <IconButton
                    label="Close"
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full text-muted-foreground"
                    onClick={dismissVoiceChat}
                  >
                    <X />
                  </IconButton>
                )}
              </div>
              {chat.error && chat.status !== "error" && (
                <p role="alert" className="px-3 pb-2 text-xs text-destructive">{chat.error}</p>
              )}
              {chat.postId && active && (
                <Link to={`/posts/${chat.postId}`} className="sr-only focus:not-sr-only focus:block focus:px-3 focus:pb-2 focus:text-xs">
                  Open the voice chat post
                </Link>
              )}
                  </m.div>
                )}
              </AnimatePresence>
              </div>
              <AnimatePresence>
                {compact && (
                  <m.span
                    key="count"
                    aria-label={`${chat.people.length} in vc`}
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    transition={spring}
                    className="pointer-events-none absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
                  >
                    <NumberFlow value={chat.people.length} />
                  </m.span>
                )}
              </AnimatePresence>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
