import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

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

export function RingingTile({ user }: { user: Ringing }) {
  return (
    <div className="flex flex-col items-center gap-1.5" data-voice-chat-ringing={user.id}>
      <RingingAvatar user={user} className="size-20 sm:size-24 [&_[data-slot=avatar-fallback]]:text-2xl" />
      <span className="max-w-24 truncate text-xs text-muted-foreground">{name(user)}</span>
    </div>
  );
}
