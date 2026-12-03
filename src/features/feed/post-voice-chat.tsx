import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AudioLines, Globe, UserRoundCheck, Users } from "lucide-react";
import { AvatarCircles } from "@/components/ui/avatar-circles";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type PostVoiceChat as VoiceChat, type VoiceChatState } from "@/lib/api";
import { cn } from "@/lib/utils";
import { joinVoiceChat, leaveVoiceChat, useVoiceChatSelector } from "@/lib/voice-chat";

const audiences = {
  people: { icon: Users, label: "Invited people only" },
  friends: { icon: UserRoundCheck, label: "Friends only" },
  public: { icon: Globe, label: "Anyone can join" },
} as const;

function lasted(chat: VoiceChat) {
  if (!chat.endedAt) return null;
  const minutes = Math.max(1, Math.round((Date.parse(chat.endedAt) - Date.parse(chat.startedAt)) / 60_000));
  return minutes < 60 ? `Lasted ${minutes} min` : `Lasted ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Who is in a live chat, for the faces on its post. Refetched when the count changes. */
function useParticipants(postId: string, chat: VoiceChat) {
  const [people, setPeople] = useState<{ key: string; users: VoiceChatState["participants"] }>({ key: "", users: [] });
  const key = chat.endedAt ? "" : `${postId}:${chat.participantCount}`;
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api.voiceChat(postId, controller.signal).then(
        (state) => setPeople({ key, users: state.participants }),
        () => undefined,
      );
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, postId]);
  return people.key === key ? people.users : [];
}

/** The live/ended card on a voice chat post, with Join / Leave. */
export function PostVoiceChat({
  postId,
  title,
  chat,
  canJoin,
}: {
  postId: string;
  title: string;
  chat: VoiceChat;
  canJoin: boolean;
}) {
  const session = useVoiceChatSelector((current) => (current.postId === postId ? current : null));
  const ended = chat.endedAt !== null;
  const here = session !== null && (session.status === "live" || session.status === "reconnecting");
  const joining = session?.status === "connecting";
  const fetched = useParticipants(postId, chat);
  // While we're in it, our own session knows best (and updates instantly).
  const faces = session && here
    ? session.people.map((person) => ({ id: person.id, handle: person.handle, displayName: person.name, avatarUrl: person.avatarUrl }))
    : fetched;
  const count = session && here ? session.people.length : chat.participantCount;
  const audience = audiences[chat.audience];
  const AudienceIcon = audience.icon;

  return (
    <div
      data-post-voice-chat={ended ? "ended" : "live"}
      className={cn(
        "mt-3 flex min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
        ended ? "border border-border" : "bg-linear-to-br from-green-800 via-[#0a2514] via-50% to-neutral-950 text-white",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative grid size-9 shrink-0 place-items-center rounded-full",
          ended ? "bg-muted text-muted-foreground" : "bg-white/15 text-white",
        )}
      >
        <AudioLines className="relative size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-semibold">
          {ended ? "Voice chat ended" : here ? "You're in this voice chat" : "Live voice chat"}
        </p>
        <p className={cn("flex items-center gap-1 text-xs", ended ? "text-muted-foreground" : "text-white/75")}>
          <Tooltip>
            <TooltipTrigger
              closeOnClick={false}
              render={
                <span
                  role="img"
                  aria-label={audience.label}
                  tabIndex={0}
                  className="inline-flex size-4 shrink-0 cursor-default items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              }
            >
              <AudienceIcon aria-hidden="true" className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>{audience.label}</TooltipContent>
          </Tooltip>
          {ended ? (
            <span>{lasted(chat)}</span>
          ) : (
            <span className="tabular-nums">
              <NumberFlow value={count} /> {count === 1 ? "person" : "people"} talking
            </span>
          )}
        </p>
      </div>
      {!ended && faces.length > 0 && (
        <AvatarCircles
          people={faces.slice(0, 3)}
          extra={Math.max(0, count - 3)}
          hatless
          className="hidden shrink-0 sm:flex"
        />
      )}
      {!ended && (here ? (
        <Button size="sm" className="shrink-0 rounded-full bg-white/15 text-white hover:bg-white/25" onClick={() => void leaveVoiceChat()}>
          Leave
        </Button>
      ) : (
        <Button
          size="sm"
          className="shrink-0 rounded-full bg-white text-green-950 hover:bg-white/90"
          disabled={!canJoin || joining}
          onClick={() => void joinVoiceChat({ postId, title, hostId: chat.hostId })}
        >
          {joining && <Spinner className="size-3.5" />}
          Join
        </Button>
      ))}
    </div>
  );
}
