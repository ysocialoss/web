import { Suspense, lazy, useEffect, useState } from "react";
import * as m from "motion/react-m";
import NumberFlow from "@number-flow/react";
import { ChevronLeft, Mic, PhoneOff, Power, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  endVoiceChat,
  enableVoiceChatAudio,
  kickVotesNeeded,
  leaveVoiceChat,
  type VoiceChatPerson,
  type VoiceChatSession,
} from "@/lib/voice-chat";
import { SpeakerAvatar } from "./speaker-avatar";
import { ScreenShareControl } from "./screen-share-control";
import { DeafenControl, MicControl, Tip, controlGroup } from "./voice-chat-audio-controls";
import { PersonBadges, PersonPopover } from "./voice-chat-person";
import { RingingTile } from "./ringing-tile";
import { useChatCall } from "@/features/dms/dm-calls";

const CallStage = lazy(() => import("./call-stage"));

function clock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

function CallTimer({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  if (startedAt === null) return null;
  return (
    <span className="tabular-nums">
      {clock(Math.max(0, Math.floor((now - startedAt) / 1000)))}
    </span>
  );
}

function PersonTile({
  person,
  chat,
  host,
  count,
}: {
  person: VoiceChatPerson;
  chat: VoiceChatSession;
  host: boolean;
  count: number;
}) {
  const kickNeeded = kickVotesNeeded(count);
  const flagged =
    person.muted || person.deafened || person.mutedForMe || person.hostMuted;
  const details = [
    person.id === chat.hostId ? "Host" : null,
    !person.local && person.volume !== 1 && !person.mutedForMe
      ? `Volume ${Math.round(person.volume * 100)}%`
      : null,
    person.kickVoters.length > 0 && kickNeeded !== null
      ? `Kick votes ${person.kickVoters.length}/${kickNeeded}`
      : null,
  ].filter((line): line is string => line !== null);
  return (
    <Tooltip>
      <PersonPopover person={person} chat={chat} host={host}>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label={person.local ? "You" : person.name}
              data-voice-chat-tile={person.id}
              className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
          }
        >
          <SpeakerAvatar
            person={person}
            className="size-20 ring-offset-background sm:size-24 [&_[data-slot=avatar-fallback]]:text-2xl"
          />
          {flagged && (
            <span className="absolute -right-1.5 -bottom-1.5 rounded-md border bg-background p-1 [&_svg]:size-3.5">
              <PersonBadges person={person} />
            </span>
          )}
        </TooltipTrigger>
      </PersonPopover>
      <TooltipContent side="bottom" className="flex-col items-start gap-0.5">
        <span className="font-medium">
          {person.local ? `${person.name} (you)` : person.name}
        </span>
        {person.handle && <span className="opacity-70">@{person.handle}</span>}
        {details.map((line) => (
          <span key={line} className="opacity-70">
            {line}
          </span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}

export function VoiceChatFullscreen({
  chat,
  viewerId,
  onClose,
}: {
  chat: VoiceChatSession;
  viewerId: string | null;
  onClose: () => void;
}) {
  const host = viewerId !== null && chat.hostId === viewerId;
  const live = chat.status === "live";
  const ringing = (useChatCall(chat.dmId)?.ringing ?? []).filter(
    (entry) => !chat.people.some((person) => person.id === entry.user.id),
  );
  const waiting =
    chat.status === "connecting" || chat.status === "reconnecting";

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--overlay-z", "70");
    return () => {
      root.style.removeProperty("--overlay-z");
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("[data-popup-open]")) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <m.div
      role="dialog"
      aria-modal="true"
      aria-label={chat.title || "Voice chat"}
      data-voice-chat-fullscreen={chat.status}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[60] flex flex-col bg-background text-foreground"
    >
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 sm:px-5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="justify-self-start rounded-lg"
          onClick={onClose}
          data-voice-chat-back=""
        >
          <ChevronLeft />
          Back
        </Button>
        <div className="min-w-0 text-center">
          <h1 className="truncate text-sm font-semibold sm:text-base">
            {chat.title || "Voice chat"}
          </h1>
        </div>
        <span aria-hidden="true" />
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-2 sm:px-8">
        {chat.streams.length > 0 ? (
          <Suspense fallback={null}>
            <CallStage chat={chat} host={host} ringing={ringing.map((entry) => entry.user)} className="py-2" />
          </Suspense>
        ) : chat.people.length > 0 || ringing.length > 0 ? (
          <ul
            aria-label="In this voice chat"
            data-people={chat.people.length}
            className="mx-auto my-auto flex max-w-4xl flex-wrap justify-center gap-5 py-4 sm:gap-7"
          >
            {chat.people.map((person) => (
              <li key={person.id}>
                <PersonTile
                  person={person}
                  chat={chat}
                  host={host}
                  count={chat.people.length}
                />
              </li>
            ))}
            {ringing.map((entry) => (
              <li key={entry.user.id}>
                <RingingTile user={entry.user} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid flex-1 place-items-center text-muted-foreground">
            {waiting ? (
              <Spinner className="size-6" />
            ) : (
              <Mic className="size-6" aria-hidden="true" />
            )}
          </div>
        )}
      </main>

      <div className="px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:px-6">
        {(chat.error && chat.status !== "error") || chat.audioBlocked ? (
          <div className="mx-auto mb-3 flex max-w-md flex-col items-center gap-2 text-center">
            {chat.error && chat.status !== "error" && (
              <p role="alert" className="text-xs text-destructive">
                {chat.error}
              </p>
            )}
            {chat.audioBlocked && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="rounded-lg"
                onClick={() => void enableVoiceChatAudio()}
              >
                <Volume2 />
                Turn on call audio
              </Button>
            )}
          </div>
        ) : null}
        <p
          className="mb-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"
          aria-live="polite"
          data-voice-chat-status=""
        >
          {live ? (
            <>
              <CallTimer startedAt={chat.startedAt} />
              <span aria-hidden="true">·</span>
              <span>
                <NumberFlow value={chat.people.length} /> in vc
              </span>
            </>
          ) : waiting ? (
            <>
              <Spinner className="size-3" />
              {chat.status === "connecting" ? "Connecting…" : "Reconnecting…"}
            </>
          ) : (
            <span className={cn(chat.status === "error" && "text-destructive")}>
              {chat.status === "ended"
                ? "Voice chat ended"
                : chat.error || "Disconnected"}
            </span>
          )}
        </p>
        <div
          role="toolbar"
          aria-label="Call controls"
          className="mx-auto flex w-fit max-w-full flex-wrap items-stretch justify-center gap-2"
        >
          <div className={controlGroup}>
            <MicControl chat={chat} />
            <DeafenControl chat={chat} />
          </div>
          <ScreenShareControl chat={chat} />
          {host && live && (
            <div className={controlGroup}>
              <Button
                type="button"
                variant="ghost"
                aria-label="End for everyone"
                className="h-10 rounded-md px-3 text-destructive hover:text-destructive max-sm:w-10 max-sm:px-0 pointer-coarse:max-sm:size-11"
                onClick={() => void endVoiceChat()}
              >
                <Power aria-hidden="true" className="sm:hidden" />
                <span className="max-sm:sr-only">End for everyone</span>
              </Button>
            </div>
          )}
          <Tip label="Leave voice chat">
            <Button
              type="button"
              aria-label="Leave voice chat"
              className="h-auto pointer-coarse:h-auto min-h-12 w-16 self-stretch rounded-lg bg-destructive text-white hover:bg-destructive/85"
              onClick={() => void leaveVoiceChat()}
            >
              <PhoneOff />
            </Button>
          </Tip>
        </div>
      </div>
    </m.div>
  );
}
