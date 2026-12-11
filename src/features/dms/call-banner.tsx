import { useEffect } from "react";
import { Phone, PhoneOff } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { RingingAvatar } from "@/components/ringing-tile";
import { SpeakerAvatar } from "@/components/speaker-avatar";
import { DeafenControl, MicControl, Tip, controlGroup } from "@/components/voice-chat-audio-controls";
import { PersonBadges } from "@/components/voice-chat-person";
import { api } from "@/lib/api";
import { startRinging, stopRinging } from "@/lib/ring-sound";
import { cn } from "@/lib/utils";
import { joinDmCall, leaveVoiceChat, useVoiceChat, type VoiceChatSession } from "@/lib/voice-chat";
import { dropMyRing, useChatCall } from "./dm-calls";

export const inThisCall = (session: Pick<VoiceChatSession, "dmId" | "status">, id: string) =>
  session.dmId === id && session.status !== "idle" && session.status !== "ended" && session.status !== "error";

const avatarSize = "size-16 ring-offset-black sm:size-20 [&_[data-slot=avatar-fallback]]:text-xl";

function Name({ children }: { children: string }) {
  return <span className="max-w-24 truncate text-xs text-white/70">{children}</span>;
}

export function CallBanner({ id, title }: { id: string; title: string }) {
  const call = useChatCall(id);
  const chat = useVoiceChat();
  const inCall = inThisCall(chat, id);
  const ringingMe = call?.myRingUntil != null && !inCall;
  useEffect(() => {
    if (!ringingMe) return;
    startRinging();
    return stopRinging;
  }, [ringingMe]);
  if (!call && !inCall) return null;
  const caller = call?.participants.find((user) => user.id === call.startedBy) ?? call?.participants[0];
  const callerName = caller ? caller.displayName || caller.handle : null;
  const waiting = chat.status === "connecting" || chat.status === "reconnecting";
  const present = inCall ? chat.people.map((person) => person.id) : (call?.participants ?? []).map((user) => user.id);
  const ringing = (call?.ringing ?? []).filter((entry) => !present.includes(entry.user.id));
  const count = inCall ? chat.people.length : (call?.participants.length ?? 0);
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
      className="dark flex h-60 shrink-0 flex-col bg-black text-white sm:h-72"
    >
      <div className="flex items-center gap-2 px-4 pt-3 text-sm" aria-live="polite">
        {ringingMe && (
          <span className="relative grid size-2 place-items-center">
            <span aria-hidden="true" className="absolute inline-flex size-full animate-ping rounded-full bg-green-500/70 motion-reduce:animate-none" />
            <span className="relative size-2 rounded-full bg-green-500" />
          </span>
        )}
        <span className="font-medium">{heading}</span>
        <span className="min-w-0 truncate text-white/60">{title}</span>
      </div>
      <ul aria-label="In this call" className="my-auto flex flex-wrap items-start justify-center gap-5 px-4 sm:gap-7">
        {inCall
          ? chat.people.map((person) => (
              <li key={person.id} className="flex flex-col items-center gap-1.5" data-call-person={person.id}>
                <span className="relative">
                  <SpeakerAvatar person={person} className={avatarSize} />
                  {(person.muted || person.deafened || person.hostMuted) && (
                    <span className="absolute -right-1.5 -bottom-1.5 rounded-md border border-white/15 bg-black p-1 [&_svg]:size-3.5">
                      <PersonBadges person={person} />
                    </span>
                  )}
                </span>
                <Name>{person.local ? "You" : person.name}</Name>
              </li>
            ))
          : (call?.participants ?? []).map((user) => (
              <li key={user.id} className="flex flex-col items-center gap-1.5" data-call-person={user.id}>
                <Avatar userId={user.id} hatless className={cn("ring-2 ring-transparent ring-offset-2", avatarSize)}>
                  {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                  <AvatarFallback className="text-xs">{(user.displayName || user.handle).slice(0, 2)}</AvatarFallback>
                </Avatar>
                <Name>{user.displayName || user.handle}</Name>
              </li>
            ))}
        {ringing.map((entry) => (
          <li key={entry.user.id} className="flex flex-col items-center gap-1.5" data-voice-chat-ringing={entry.user.id}>
            <RingingAvatar user={entry.user} className={cn(avatarSize, "ring-offset-black")} />
            <Name>{entry.user.displayName || entry.user.handle}</Name>
          </li>
        ))}
        {inCall && count === 0 && (
          <li className="grid h-16 place-items-center sm:h-20">
            <Spinner className="size-5" />
          </li>
        )}
      </ul>
      {chat.error && inCall && chat.status !== "error" && (
        <p role="alert" className="px-4 pb-1 text-center text-xs text-red-300">{chat.error}</p>
      )}
      <div role="toolbar" aria-label="Call controls" className="flex flex-wrap items-center justify-center gap-2 px-4 pt-1 pb-4">
        <div inert={!inCall} className={cn(controlGroup, "bg-white/10", !inCall && "opacity-50")}>
          <MicControl chat={chat} />
          <DeafenControl chat={chat} />
        </div>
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
    </section>
  );
}
