import { Suspense, lazy, useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Maximize2, Phone, PhoneOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { CallerAvatar, RingingAvatar } from "@/components/ringing-tile";
import { SpeakerAvatar } from "@/components/speaker-avatar";
import { ScreenShareControl } from "@/components/screen-share-control";
import { DeafenControl, MicControl, Tip, controlGroup } from "@/components/voice-chat-audio-controls";
import { PersonBadges, PersonPopover } from "@/components/voice-chat-person";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { requestVoiceChatFullscreen } from "@/lib/voice-chat-ui";
import { joinDmCall, leaveVoiceChat, useVoiceChat, type VoiceChatSession } from "@/lib/voice-chat";
import { dropMyRing, useChatCall } from "./dm-calls";
import { UserHover } from "./message-row";

export const inThisCall = (session: Pick<VoiceChatSession, "dmId" | "status">, id: string) =>
  session.dmId === id && session.status !== "idle" && session.status !== "ended" && session.status !== "error";

const CallStage = lazy(() => import("@/components/call-stage"));

const HEIGHT_KEY = "ysocial:call-banner-height";
const STAGE_HEIGHT = 360;
const MIN_HEIGHT = 160;
const DEFAULT_HEIGHT = 240;

const maxHeight = () => Math.max(MIN_HEIGHT, Math.round(window.innerHeight * 0.7));
const clampHeight = (value: number, floor = MIN_HEIGHT) => Math.min(Math.max(maxHeight(), floor), Math.max(floor, Math.round(value)));

function storedHeight() {
  try {
    const value = Number(localStorage.getItem(HEIGHT_KEY));
    return Number.isFinite(value) && value > 0 ? clampHeight(value) : DEFAULT_HEIGHT;
  } catch {
    return DEFAULT_HEIGHT;
  }
}

function useBannerHeight() {
  const [height, setHeight] = useState(storedHeight);
  const latest = useRef(height);
  const commit = useCallback((next: number, floor = MIN_HEIGHT) => {
    const clamped = clampHeight(next, floor);
    latest.current = clamped;
    setHeight(clamped);
  }, []);
  const save = useCallback(() => {
    try {
      localStorage.setItem(HEIGHT_KEY, String(latest.current));
    } catch {
      return;
    }
  }, []);
  return { height, commit, save, latest };
}

const avatarSize = "size-16 ring-offset-black sm:size-20 [&_[data-slot=avatar-fallback]]:text-xl";

function Name({ children }: { children: string }) {
  return <span className="max-w-24 truncate text-xs text-white/70">{children}</span>;
}

export function CallBanner({ id, title, showTitle }: { id: string; title: string; showTitle: boolean }) {
  const call = useChatCall(id);
  const chat = useVoiceChat();
  const inCall = inThisCall(chat, id);
  const ringingMe = call?.myRingUntil != null && !inCall;
  const size = useBannerHeight();
  const section = useRef<HTMLElement>(null);
  const drag = useRef<{ startY: number; startHeight: number; floor: number } | null>(null);
  const contentFloor = () =>
    Array.from(section.current?.children ?? []).reduce(
      (total, child) => total + (child.hasAttribute("data-call-banner-resize") ? 0 : (child as HTMLElement).offsetHeight),
      0,
    ) + 8;
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, startHeight: section.current?.offsetHeight ?? size.latest.current, floor: Math.max(MIN_HEIGHT, contentFloor()) };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) size.commit(drag.current.startHeight + event.clientY - drag.current.startY, drag.current.floor);
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    size.save();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 16;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    size.commit((section.current?.offsetHeight ?? size.latest.current) + (event.key === "ArrowDown" ? step : -step), Math.max(MIN_HEIGHT, contentFloor()));
    size.save();
  };
  if (!inCall && (!call || (call.participants.length === 0 && call.ringing.length === 0))) return null;
  const caller = call?.participants.find((user) => user.id === call.startedBy) ?? call?.participants[0];
  const callerName = caller ? caller.displayName || caller.handle : null;
  const waiting = chat.status === "connecting" || chat.status === "reconnecting";
  const present = inCall ? chat.people.map((person) => person.id) : (call?.participants ?? []).map((user) => user.id);
  const ringing = (call?.ringing ?? []).filter((entry) => !present.includes(entry.user.id));
  const count = inCall ? chat.people.length : (call?.participants.length ?? 0);
  const staged = inCall && chat.streams.length > 0;
  const heading = ringingMe
    ? callerName ? `${callerName} is calling` : "Incoming call"
    : waiting
      ? chat.status === "connecting" ? "Connecting…" : "Reconnecting…"
      : `${count} in the call`;
  return (
    <section
      role="region"
      aria-label="Call"
      data-dm-call-banner={inCall ? "joined" : ringingMe ? "ringing" : "live"}
      ref={section}
      style={{ height: staged ? Math.max(size.height, Math.min(STAGE_HEIGHT, maxHeight())) : size.height, minHeight: "min-content" }}
      className="dark relative flex shrink-0 flex-col overflow-hidden bg-black text-white"
    >
      <div className="flex items-center gap-2 px-4 pt-3 text-sm" aria-live="polite">
        <span className="font-medium">{heading}</span>
        {showTitle && <span className="min-w-0 truncate text-white/60">{title}</span>}
        {inCall && (
          <Tip label="Full screen">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Open the call full screen"
              data-call-banner-fullscreen=""
              className="ml-auto text-white/70 hover:bg-white/10 hover:text-white"
              onClick={requestVoiceChatFullscreen}
            >
              <Maximize2 aria-hidden="true" />
            </Button>
          </Tip>
        )}
      </div>
      {staged ? (
        <Suspense fallback={<div className="min-h-0 flex-1" />}>
          <CallStage chat={chat} host={false} ringing={ringing.map((entry) => entry.user)} className="mx-4 mt-2" />
        </Suspense>
      ) : (
        <ul aria-label="In this call" className="my-auto flex flex-wrap items-start justify-center gap-5 px-4 sm:gap-7">
          {inCall
            ? chat.people.map((person) => (
                <li key={person.id} className="flex flex-col items-center gap-1.5" data-call-person={person.id}>
                  <PersonPopover person={person} chat={chat} host={false}>
                    <button
                      type="button"
                      aria-label={person.local ? "You" : person.name}
                      className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                    >
                      <SpeakerAvatar person={person} className={avatarSize} />
                      {(person.muted || person.deafened || person.hostMuted) && (
                        <span className="absolute -right-1.5 -bottom-1.5 rounded-md border border-white/15 bg-black p-1 [&_svg]:size-3.5">
                          <PersonBadges person={person} />
                        </span>
                      )}
                    </button>
                  </PersonPopover>
                  <Name>{person.local ? "You" : person.name}</Name>
                </li>
              ))
            : (call?.participants ?? []).map((user) => (
                <li key={user.id} className="flex flex-col items-center gap-1.5" data-call-person={user.id}>
                  <UserHover user={user}>
                    {ringingMe && user.id === caller?.id ? (
                      <CallerAvatar user={user} className={cn(avatarSize, "ring-offset-black")} />
                    ) : (
                      <Avatar userId={user.id} hatless className={cn("ring-2 ring-transparent ring-offset-2", avatarSize)}>
                        {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                        <AvatarFallback className="text-xs">{(user.displayName || user.handle).slice(0, 2)}</AvatarFallback>
                      </Avatar>
                    )}
                  </UserHover>
                  <Name>{user.displayName || user.handle}</Name>
                </li>
              ))}
          {ringing.map((entry) => (
            <li key={entry.user.id} className="flex flex-col items-center gap-1.5" data-voice-chat-ringing={entry.user.id}>
              <UserHover user={entry.user}>
                <RingingAvatar user={entry.user} className={cn(avatarSize, "ring-offset-black")} />
              </UserHover>
              <Name>{entry.user.displayName || entry.user.handle}</Name>
            </li>
          ))}
          {inCall && count === 0 && (
            <li className="grid h-16 place-items-center sm:h-20">
              <Spinner className="size-5" />
            </li>
          )}
        </ul>
      )}
      {chat.error && inCall && chat.status !== "error" && (
        <p role="alert" className="px-4 pb-1 text-center text-xs text-red-300">{chat.error}</p>
      )}
      <div role="toolbar" aria-label="Call controls" className="flex flex-wrap items-center justify-center gap-2 px-4 pt-1 pb-4">
        {inCall && (
          <div className={cn(controlGroup, "bg-white/10")}>
            <MicControl chat={chat} />
            <DeafenControl chat={chat} />
          </div>
        )}
        {inCall && <ScreenShareControl chat={chat} className="bg-white/10" />}
        {inCall ? (
          <Tip label="Leave the call">
            <Button
              type="button"
              aria-label="Leave the call"
              className="h-auto min-h-12 w-16 rounded-lg bg-destructive text-white hover:bg-destructive/85"
              onClick={() => void leaveVoiceChat()}
            >
              <PhoneOff />
            </Button>
          </Tip>
        ) : (
          <>
            <Button
              type="button"
              className="h-auto min-h-12 rounded-lg bg-green-600 px-5 text-white hover:bg-green-600/85"
              onClick={() => {
                dropMyRing(id);
                void joinDmCall({ conversationId: id, title }, false);
              }}
            >
              <Phone aria-hidden="true" /> Join
            </Button>
            {ringingMe && (
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-12 rounded-lg border-white/20 bg-transparent px-4 text-white hover:bg-white/10"
                onClick={() => {
                  dropMyRing(id);
                  void api.declineDmCall(id).catch(() => undefined);
                }}
              >
                <PhoneOff aria-hidden="true" /> Decline
              </Button>
            )}
          </>
        )}
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize the call"
        aria-valuemin={MIN_HEIGHT}
        aria-valuemax={maxHeight()}
        aria-valuenow={size.height}
        tabIndex={0}
        data-call-banner-resize=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className="absolute inset-x-0 bottom-0 z-10 flex h-3 cursor-row-resize touch-none items-center justify-center outline-none after:h-1 after:w-10 after:rounded-full after:bg-white/25 hover:after:bg-white/50 focus-visible:after:bg-white/70"
      />
    </section>
  );
}
