import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ringPhase } from "@/lib/ring-sound";
import { cn } from "@/lib/utils";
import { useState } from "react";

type Ringing = { id: string; displayName: string; handle: string; avatarUrl: string | null };

const name = (user: Ringing) => user.displayName || user.handle;

export function RingingAvatar({ user, className }: { user: Ringing; className?: string }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" data-ringing-avatar={user.id}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30%] border-2 border-muted-foreground/60 [corner-shape:squircle] animate-[ring-out_1.8s_ease-out_infinite] motion-reduce:animate-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30%] border-2 border-muted-foreground/60 [corner-shape:squircle] animate-[ring-out_1.8s_ease-out_0.9s_infinite] motion-reduce:animate-none"
      />
      <Avatar userId={user.id} hatless className={cn("ring-2 ring-muted-foreground/40 ring-offset-2 ring-offset-card grayscale", className)}>
        {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="opacity-60" />}
        <AvatarFallback className="text-[0.6rem] opacity-60">{name(user).slice(0, 2)}</AvatarFallback>
      </Avatar>
    </span>
  );
}

export function CallerAvatar({ user, className }: { user: Ringing; className?: string }) {
  const [phase] = useState(ringPhase);
  const delay = { animationDelay: `-${phase}s` };
  return (
    <span className="relative inline-grid shrink-0 place-items-center" data-caller-avatar={user.id}>
      <span
        aria-hidden="true"
        style={delay}
        className="pointer-events-none absolute inset-0 rounded-[30%] border-2 border-green-500 [corner-shape:squircle] animate-[ring-pulse_4s_linear_infinite] motion-reduce:animate-none"
      />
      <span
        aria-hidden="true"
        style={{ animationDelay: `-${phase + 0.25}s` }}
        className="pointer-events-none absolute inset-0 rounded-[30%] border-2 border-green-500/70 [corner-shape:squircle] animate-[ring-pulse_4s_linear_infinite] motion-reduce:animate-none"
      />
      <Avatar userId={user.id} hatless className={cn("ring-2 ring-green-500/60 ring-offset-2 ring-offset-card", className)}>
        {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback className="text-[0.6rem]">{name(user).slice(0, 2)}</AvatarFallback>
      </Avatar>
    </span>
  );
}

export function RingingTile({ user }: { user: Ringing }) {
  return (
    <div className="flex flex-col items-center gap-1.5" data-voice-chat-ringing={user.id}>
      <RingingAvatar user={user} className="size-20 sm:size-24 [&_[data-slot=avatar-fallback]]:text-2xl" />
      <span className="max-w-24 truncate text-xs text-muted-foreground">{name(user)}</span>
    </div>
  );
}
