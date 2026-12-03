import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { VoiceChatPerson } from "@/lib/voice-chat";

/** A voice chat participant's avatar. A green ring shows who is talking right now. */
export function SpeakerAvatar({ person, className }: { person: VoiceChatPerson; className?: string }) {
  // Someone we muted for ourselves never lights up: we don't hear them.
  const talking = person.speaking && !person.muted && !person.mutedForMe;
  return (
    <Avatar
      userId={person.id}
      hatless
      data-speaking={talking ? "" : undefined}
      className={cn(
        "ring-2 ring-transparent ring-offset-2 ring-offset-card transition-[box-shadow,scale,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
        talking && "scale-105 ring-green-500",
        person.deafened && "opacity-60",
        className,
      )}
    >
      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className="text-[0.6rem]">{person.name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  );
}
