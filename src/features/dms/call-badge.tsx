import type { ReactNode } from "react";
import { Volume2 } from "lucide-react";
import { useVoiceChatSelector } from "@/lib/voice-chat";
import { cn } from "@/lib/utils";
import { useChatCalls } from "./dm-calls";

export function useCallBadgeState() {
  const live = useChatCalls().length > 0;
  const joined = useVoiceChatSelector(
    (session) => session.dmId !== null && (session.status === "live" || session.status === "connecting" || session.status === "reconnecting"),
  );
  return joined ? "joined" : live ? "live" : null;
}

export function CallBadge({ className }: { className?: string }) {
  const state = useCallBadgeState();
  if (!state) return null;
  return (
    <span
      role="img"
      aria-label={state === "joined" ? "You are in a call" : "A call is in progress"}
      data-call-badge={state}
      className={cn(
        "grid h-4 min-w-4 place-items-center rounded-full ring-2 ring-background",
        state === "joined" ? "bg-green-600 text-black" : "bg-foreground text-background",
        className,
      )}
    >
      <Volume2 aria-hidden="true" className="size-2.5" />
    </span>
  );
}

export function BadgeCycle({ first, second, className }: { first: ReactNode; second: ReactNode; className?: string }) {
  return (
    <span className={cn("grid justify-items-end", className)} data-badge-cycle="">
      <span className="col-start-1 row-start-1 animate-[badge-swap_3.6s_ease-in-out_infinite] motion-reduce:animate-none">{first}</span>
      <span className="col-start-1 row-start-1 animate-[badge-swap_3.6s_ease-in-out_-1.8s_infinite] motion-reduce:hidden">{second}</span>
    </span>
  );
}

export function MessagesBadge({
  count,
  label,
  className,
  countClassName,
  callClassName,
}: {
  count: number;
  label: string;
  className?: string;
  countClassName: string;
  callClassName?: string;
}) {
  const state = useCallBadgeState();
  if (!state && count <= 0) return null;
  const call = state ? <CallBadge className={callClassName} /> : null;
  const counter = count > 0 ? <span aria-hidden="true" className={countClassName}>{label}</span> : null;
  if (call && counter) return <BadgeCycle className={className} first={counter} second={call} />;
  return <span className={cn("flex items-center", className)}>{call ?? counter}</span>;
}
