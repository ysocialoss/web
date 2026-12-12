import { useId, useState, useSyncExternalStore, type MouseEvent, type ReactElement } from "react";
import { Link } from "react-router";
import {
  Gavel,
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  UserX,
  Volume2,
  VolumeX,
} from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  MAX_PERSON_VOLUME,
  kickFromVoiceChat,
  kickVotesNeeded,
  setHostMuted,
  setPersonVolume,
  toggleVoiceChatDeafen,
  toggleVoiceChatMute,
  togglePersonMutedForMe,
  voteToKick,
  type VoiceChatPerson,
  type VoiceChatSession,
} from "@/lib/voice-chat";
import { SpeakerAvatar } from "./speaker-avatar";

/** Small state icons next to a person: deafened, muted by host, muted for me. */
export function PersonBadges({ person }: { person: VoiceChatPerson }) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
      {person.mutedForMe && <VolumeX aria-label="Muted for you" className="size-4" />}
      {person.deafened && <HeadphoneOff aria-label="Deafened" className="size-4" />}
      {person.hostMuted ? (
        <MicOff aria-label="Muted by the host" className="size-4 text-destructive" />
      ) : (
        person.muted && <MicOff aria-label="Muted" className="size-4" />
      )}
    </span>
  );
}

function ActionRow({
  icon: Icon,
  label,
  hint,
  active,
  destructive,
  disabled,
  onClick,
}: {
  icon: typeof Mic;
  label: string;
  hint?: string;
  active?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm outline-none transition-[background-color,color,scale] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] enabled:hover:bg-muted enabled:active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 motion-reduce:transition-none",
        destructive && "text-destructive",
        active && !destructive && "bg-muted",
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/** Everything you can do about one person in the chat. Opens on press; a drawer on phones. */
export function PersonPanel({ person, chat, host }: { person: VoiceChatPerson; chat: VoiceChatSession; host: boolean }) {
  const [confirmKick, setConfirmKick] = useState(false);
  const percent = Math.round(person.volume * 100);
  const targetIsHost = person.id === chat.hostId;
  const needed = kickVotesNeeded(chat.people.length);
  const voted = chat.people.some((entry) => entry.local && person.kickVoters.includes(entry.id));
  const votes = person.kickVoters.length;

  return (
    <>
      <PopoverHeader className="flex-row items-center gap-3">
        <SpeakerAvatar person={person} className="size-10" />
        <div className="min-w-0 flex-1">
          <PopoverTitle className="truncate">
            {person.local ? `${person.name} (you)` : person.name}
          </PopoverTitle>
          <PopoverDescription className="truncate text-xs">
            {person.handle ? (
              <Link to={`/@${person.handle}`} className="hover:underline">@{person.handle}</Link>
            ) : null}
            {targetIsHost && <span>{person.handle ? " · " : ""}Host</span>}
          </PopoverDescription>
        </div>
        <PersonBadges person={person} />
      </PopoverHeader>

      {person.local ? (
        <div className="-mx-1 space-y-0.5">
          <ActionRow
            icon={chat.muted ? MicOff : Mic}
            label={chat.muted ? "Unmute" : "Mute"}
            hint={chat.hostMuted ? "The host muted you" : undefined}
            active={chat.muted}
            disabled={chat.hostMuted && chat.muted}
            onClick={() => void toggleVoiceChatMute()}
          />
          <ActionRow
            icon={chat.deafened ? HeadphoneOff : Headphones}
            label={chat.deafened ? "Undeafen" : "Deafen"}
            hint="Stop hearing everyone and mute yourself"
            active={chat.deafened}
            onClick={() => void toggleVoiceChatDeafen()}
          />
        </div>
      ) : (
        <>
          <div>
            <div className="flex items-center gap-2">
              <IconButton
                label={person.mutedForMe ? `Unmute ${person.name} for you` : `Mute ${person.name} for you`}
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-pressed={person.mutedForMe}
                className={cn("-ml-1 rounded-full", person.mutedForMe ? "text-destructive" : "text-muted-foreground")}
                onClick={() => togglePersonMutedForMe(person.id)}
              >
                {person.mutedForMe || percent === 0 ? <VolumeX /> : <Volume2 />}
              </IconButton>
              <Slider
                min={0}
                max={MAX_PERSON_VOLUME * 100}
                step={5}
                value={[person.mutedForMe ? 0 : percent]}
                thumbLabel={`Volume for ${person.name}`}
                onValueChange={(value) => setPersonVolume(person.id, (Array.isArray(value) ? value[0] : value) / 100)}
              />
              <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                {person.mutedForMe ? "Muted" : `${percent}%`}
              </span>
            </div>
          </div>

          {!targetIsHost && (host || needed !== null) && (
            <div className="-mx-1 space-y-0.5 border-t pt-2">
              {host ? (
                <>
                  <ActionRow
                    icon={person.hostMuted ? Mic : MicOff}
                    label={person.hostMuted ? "Let them speak" : "Mute for everyone"}
                    hint={person.hostMuted ? "They can unmute themselves again" : "They can still listen"}
                    active={person.hostMuted}
                    onClick={() => void setHostMuted(person.id, !person.hostMuted)}
                  />
                  <ActionRow
                    icon={UserX}
                    label={confirmKick ? `Kick ${person.name}?` : "Kick from this vc"}
                    hint={confirmKick ? "Press again. They can't come back." : undefined}
                    destructive
                    onClick={() => {
                      if (!confirmKick) setConfirmKick(true);
                      else void kickFromVoiceChat(person.id);
                    }}
                  />
                </>
              ) : (
                <ActionRow
                  icon={Gavel}
                  label={voted ? "Take back your vote" : "Vote to kick"}
                  hint={`${votes} of ${needed} votes · three quarters of the room must agree`}
                  active={voted}
                  destructive={!voted}
                  onClick={() => void voteToKick(person.id, !voted)}
                />
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}

let openPerson: string | null = null;
const personListeners = new Set<() => void>();

function showPerson(token: string | null) {
  if (openPerson === token) return;
  openPerson = token;
  for (const listener of personListeners) listener();
}

function subscribeOpenPerson(listener: () => void) {
  personListeners.add(listener);
  return () => {
    personListeners.delete(listener);
  };
}

function readOpenPerson() {
  return openPerson;
}

/** Wraps a row or avatar so pressing it opens that person's panel; only one panel is open at a time. */
export function PersonPopover({
  person,
  chat,
  host,
  children,
}: {
  person: VoiceChatPerson;
  chat: VoiceChatSession;
  host: boolean;
  children: ReactElement;
}) {
  const token = useId();
  const open = useSyncExternalStore(subscribeOpenPerson, readOpenPerson, () => null) === token;
  const setOpen = (next: boolean) => {
    if (next) showPerson(token);
    else if (openPerson === token) showPerson(null);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={children}
        onContextMenu={(event: MouseEvent) => {
          event.preventDefault();
          setOpen(true);
        }}
      />
      <PopoverContent side="top" align="start" sideOffset={8} className="w-80 gap-3 p-3">
        <PersonPanel person={person} chat={chat} host={host} />
      </PopoverContent>
    </Popover>
  );
}
