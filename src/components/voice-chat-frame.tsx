import { useState } from "react";
import { Link } from "react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import NumberFlow from "@number-flow/react";
import { ChevronUp, HeadphoneOff, Headphones, Mic, MicOff, PhoneOff, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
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
  const active = isActive(chat.status);
  const shown = chat.status !== "idle";
  const host = viewerId !== null && chat.hostId === viewerId;
  const talking = chat.people.some((person) => person.speaking && !person.muted);
  const waiting = chat.status === "connecting" || chat.status === "reconnecting";
  const status = statusLine(chat);
  const kickNeeded = kickVotesNeeded(chat.people.length);

  return (
    <>
      <div
        aria-hidden="true"
        data-voice-chat-border={chat.status}
        className={cn(
          "pointer-events-none fixed inset-0 z-[70] transition-[opacity,box-shadow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
          active ? "opacity-100" : "opacity-0",
          waiting
            ? "animate-pulse shadow-[inset_0_0_0_2px_var(--color-amber-500),inset_0_0_32px_-12px_var(--color-amber-500)]"
            : talking
              ? "shadow-[inset_0_0_0_2px_var(--color-green-500),inset_0_0_56px_-10px_var(--color-green-500)]"
              : "shadow-[inset_0_0_0_2px_var(--color-green-500),inset_0_0_28px_-14px_var(--color-green-500)]",
        )}
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[45] flex justify-center px-4 md:bottom-6">
        <AnimatePresence onExitComplete={() => setExpanded(false)}>
          {shown && (
            <m.div
              key="voice-chat-bar"
              role="region"
              aria-label="Voice chat"
              data-voice-chat-bar={chat.status}
              data-people={chat.people.length}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={spring}
              className="pointer-events-auto w-full max-w-sm overflow-hidden rounded-2xl border bg-card/95 text-card-foreground shadow-lg backdrop-blur-xl"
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
                  aria-expanded={expanded}
                  aria-label={expanded ? "Hide people in the voice chat" : "Show people in the voice chat"}
                  disabled={!active}
                  onClick={() => setExpanded((open) => !open)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{chat.title || "Voice chat"}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
                      {chat.status === "live" ? (
                        <>
                          <span aria-hidden="true" className="relative flex size-2">
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500/60 motion-reduce:hidden" />
                            <span className="relative inline-flex size-2 rounded-full bg-green-500" />
                          </span>
                          <span className="truncate">
                            <NumberFlow value={chat.people.length} /> in voice chat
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
    </>
  );
}
