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
        state === "joined" ? "bg-green-600 text-white" : "bg-foreground text-background",
        className,
      )}
    >
      <Volume2 aria-hidden="true" className="size-2.5" />
    </span>
  );
}
