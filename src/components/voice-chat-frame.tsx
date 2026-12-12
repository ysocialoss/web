import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import NumberFlow from "@number-flow/react";
import { ChevronUp, Maximize2, Mic, Phone, PhoneOff, Volume2, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { dropMyRing, useChatCall, useChatCalls, type ChatCall } from "@/features/dms/dm-calls";
import { api } from "@/lib/api";
import { requestComposerFocus } from "@/lib/composer-focus";
import { setVoiceChatLarge, useVoiceChatDock, useVoiceChatFullscreenRequests, useVoiceChatListDock } from "@/lib/voice-chat-ui";
import { CallerAvatar, RingingAvatar } from "./ringing-tile";
import { SpeakerAvatar } from "./speaker-avatar";
import { ScreenShareControl, loadGoLiveDialog } from "./screen-share-control";
import { DeafenControl, MicControl, controlGroup } from "./voice-chat-audio-controls";
import { VoiceChatFullscreen } from "./voice-chat-fullscreen";
import { PersonBadges, PersonPopover } from "./voice-chat-person";
import {
  canShareScreen,
  dismissVoiceChat,
  enableVoiceChatAudio,
  endVoiceChat,
  leaveVoiceChat,
  joinDmCall,
  kickVotesNeeded,
  useVoiceChat,
  type VoiceChatSession,
} from "@/lib/voice-chat";

const GoLiveDialog = lazy(loadGoLiveDialog);

const wideQuery = "(min-width: 1024px)";
const subscribeWide = (listener: () => void) => {
  const media = window.matchMedia(wideQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
};
const readWide = () => window.matchMedia(wideQuery).matches;

const spring = { type: "spring", stiffness: 390, damping: 34 } as const;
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

function IncomingCallBar({ call }: { call: ChatCall }) {
  const caller = call.participants.find((user) => user.id === call.startedBy) ?? call.participants[0];
  const title = caller ? caller.displayName || caller.handle : "Call";
  return (
    <div className="flex items-center gap-2 py-2 pr-2 pl-3">
      <span className="flex shrink-0 -space-x-2" aria-hidden="true">
        {caller && <CallerAvatar user={caller} className="size-8" />}
        {call.participants.filter((user) => user.id !== caller?.id).slice(0, 4).map((user) => (
          <Avatar key={user.id} userId={user.id} hatless className="size-7 ring-2 ring-card">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback className="text-[0.6rem]">{(user.displayName || user.handle).slice(0, 2)}</AvatarFallback>
          </Avatar>
        ))}
      </span>
      <span className="sr-only" aria-live="polite">{title} is calling</span>
      <span className="min-w-0 flex-1" />
      <IconButton
        label="Decline the call"
        type="button"
        variant="destructive"
        size="icon-lg"
        className="h-auto min-h-10 w-12 rounded-lg bg-destructive text-white hover:bg-destructive/85"
        onClick={() => {
          dropMyRing(call.conversationId);
          void api.declineDmCall(call.conversationId).catch(() => undefined);
        }}
      >
        <PhoneOff />
      </IconButton>
      <IconButton
        label="Accept the call"
        type="button"
        size="icon-lg"
        className="h-auto min-h-10 w-12 rounded-lg bg-green-600 text-black hover:bg-green-600/85"
        onClick={() => {
          dropMyRing(call.conversationId);
          void joinDmCall({ conversationId: call.conversationId, title }, false);
        }}
      >
        <Phone />
      </IconButton>
    </div>
  );
}

/**
 * While in a voice chat, a floating bar holds the controls and the avatar stack opens the
 * full-screen call view. Mounted once in the app shell, outside the routes, so navigating
 * never unmounts it.
 */
export function VoiceChatFrame({ viewerId }: { viewerId: string | null }) {
  const chat = useVoiceChat();
  const [expanded, setExpanded] = useState(false);
  const [fullscreenState, setFullscreenState] = useState<{ postId: string; path: string } | null>(null);
  const callKey = chat.postId ?? chat.dmId;
  const dmCall = useChatCall(chat.dmId);
  const requests = useVoiceChatFullscreenRequests();
  const [seenRequests, setSeenRequests] = useState(requests);
  const { pathname } = useLocation();
  const sidebarDock = useVoiceChatDock();
  const listDock = useVoiceChatListDock();
  const wide = useSyncExternalStore(subscribeWide, readWide, () => false);
  const dock = listDock ?? (wide ? sidebarDock : null);
  const docked = dock !== null;
  const inline = chat.dmId !== null && pathname === `/messages/${chat.dmId}`;
  const barRef = useRef<HTMLDivElement>(null);
  const active = isActive(chat.status);
  const calls = useChatCalls();
  const incoming = calls.find((call) => call.myRingUntil !== null && pathname !== `/messages/${call.conversationId}` && !(active && chat.dmId === call.conversationId));
  const direct = chat.dmId !== null;
  const shown = chat.status !== "idle";
  const fullscreen =
    shown && fullscreenState !== null && fullscreenState.postId === callKey && fullscreenState.path === pathname;
  const closeFullscreen = () => {
    setFullscreenState(null);
    requestComposerFocus();
  };
  if (fullscreenState !== null && !fullscreen) setFullscreenState(null);
  if (seenRequests !== requests) {
    setSeenRequests(requests);
    if (shown && callKey) setFullscreenState({ postId: callKey, path: pathname });
  }

  useEffect(() => {
    setVoiceChatLarge(shown);
    return () => setVoiceChatLarge(false);
  }, [shown]);

  const [reading, setReading] = useState<{ left: number; width: number } | null>(null);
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

  const host = viewerId !== null && chat.hostId === viewerId;
  const waiting = chat.status === "connecting" || chat.status === "reconnecting";
  const status = statusLine(chat);
  const kickNeeded = kickVotesNeeded(chat.people.length);

  const body = (
    <div className={cn("relative overflow-hidden", !docked && "rounded-[inherit] [corner-shape:inherit]")}>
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
                      {person.streaming && (
                        <span data-person-live={person.id} className="rounded-sm bg-red-600 px-1 text-[0.625rem] leading-4 font-bold tracking-wide text-white">
                          LIVE
                        </span>
                      )}
                      <PersonBadges person={person} />
                    </button>
                  </PersonPopover>
                </li>
              ))}
              {(dmCall?.ringing ?? []).filter((entry) => !chat.people.some((person) => person.id === entry.user.id)).map((entry) => (
                <li key={entry.user.id} data-voice-chat-ringing={entry.user.id} className="flex items-center gap-3 px-2 py-1.5">
                  <RingingAvatar user={entry.user} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-muted-foreground">{entry.user.displayName || entry.user.handle}</span>
                    <span className="block truncate text-xs text-muted-foreground">Calling...</span>
                  </span>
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
      <div className="flex flex-wrap items-center gap-2 py-2 pr-2 pl-3">
        <button
          type="button"
          aria-label="Open voice chat full screen"
          data-voice-chat-open-fullscreen=""
          disabled={!active}
          onClick={() => callKey && setFullscreenState({ postId: callKey, path: pathname })}
          className="group/open relative shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex shrink-0 -space-x-2">
            {chat.people.slice(0, direct ? 5 : 3).map((person) => (
              <SpeakerAvatar key={person.id} person={person} className="size-7" />
            ))}
            {!chat.people.length && (
              <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                {waiting ? <Spinner className="size-3.5" /> : <Mic className="size-3.5" aria-hidden="true" />}
              </span>
            )}
          </span>
          {active && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-background/70 text-foreground opacity-0 transition-opacity duration-200 group-hover/open:opacity-100 group-focus-visible/open:opacity-100 motion-reduce:transition-none"
            >
              <Maximize2 className="size-3.5" />
            </span>
          )}
        </button>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? "Hide people in the voice chat" : "Show people in the voice chat"}
          disabled={!active}
          onClick={() => setExpanded((open) => !open)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={cn("min-w-0 flex-1", direct && "sr-only")}>
            <span className="block truncate text-sm font-medium">{chat.title || "Voice chat"}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
              {chat.status === "live" ? (
                <span className="truncate">
                  <NumberFlow value={chat.people.length} /> in vc
                  {chat.deafened ? " · You're deafened" : chat.hostMuted ? " · Muted by host" : chat.muted && " · You're muted"}
                </span>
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
          <div className="ml-auto flex items-center gap-2">
            <div className={controlGroup}>
              <MicControl chat={chat} compact />
              <DeafenControl chat={chat} compact />
            </div>
            {canShareScreen() && <ScreenShareControl chat={chat} compact />}
            <IconButton
              label="Leave voice chat"
              type="button"
              variant="destructive"
              size="icon-lg"
              className="h-auto min-h-10 w-12 rounded-lg bg-destructive text-white hover:bg-destructive/85"
              onClick={() => void leaveVoiceChat()}
            >
              <PhoneOff />
            </IconButton>
          </div>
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
      {chat.dmId && active && (
        <Link to={`/messages/${chat.dmId}`} className="sr-only focus:not-sr-only focus:block focus:px-3 focus:pb-2 focus:text-xs">
          Open the conversation
        </Link>
      )}
      {chat.postId && active && (
        <Link to={`/posts/${chat.postId}`} className="sr-only focus:not-sr-only focus:block focus:px-3 focus:pb-2 focus:text-xs">
          Open the voice chat post
        </Link>
      )}
    </div>
  );

  return (
    <>
      {chat.pendingShare && (
        <Suspense fallback={null}>
          <GoLiveDialog stream={chat.pendingShare} />
        </Suspense>
      )}
      <AnimatePresence>
        {fullscreen && (
          <VoiceChatFullscreen key="voice-chat-fullscreen" chat={chat} viewerId={viewerId} onClose={closeFullscreen} />
        )}
      </AnimatePresence>
      <div
        style={reading ? { left: reading.left, width: reading.width, right: "auto" } : undefined}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[45] flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        <AnimatePresence onExitComplete={() => setExpanded(false)}>
          {incoming && !fullscreen && !docked && (
            <m.div
              key="incoming-call"
              role="region"
              aria-label="Incoming call"
              data-incoming-call=""
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={spring}
              className="pointer-events-auto relative w-full max-w-sm rounded-2xl border bg-card/95 text-card-foreground shadow-lg backdrop-blur-xl"
            >
              <IncomingCallBar call={incoming} />
            </m.div>
          )}
          {shown && !fullscreen && !docked && !inline && (
            <m.div
              key="voice-chat-bar"
              role="region"
              aria-label="Voice chat"
              data-voice-chat-bar={chat.status}
              data-people={chat.people.length}
              ref={barRef}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={spring}
              className="pointer-events-auto relative w-full max-w-sm rounded-2xl border bg-card/95 text-card-foreground shadow-lg backdrop-blur-xl"
            >
              {body}
            </m.div>
          )}
        </AnimatePresence>
      </div>
      {docked && incoming && !fullscreen &&
        createPortal(
          <div role="region" aria-label="Incoming call" data-incoming-call="" className="mt-3 border-t pt-3 text-card-foreground">
            <IncomingCallBar call={incoming} />
          </div>,
          dock,
        )}
      {docked &&
        shown &&
        !fullscreen &&
        !inline &&
        createPortal(
          <div
            role="region"
            aria-label="Voice chat"
            data-voice-chat-bar={chat.status}
            data-voice-chat-docked=""
            data-people={chat.people.length}
            ref={barRef}
            className="mt-3 border-t pt-3 text-card-foreground"
          >
            {body}
          </div>,
          dock,
        )}
    </>
  );
}
