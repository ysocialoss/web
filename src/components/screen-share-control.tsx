import { ScreenShare, ScreenShareOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  canShareScreen,
  requestScreenShare,
  stopScreenShare,
  type VoiceChatSession,
} from "@/lib/voice-chat";
import { Tip, TapHint, controlGroup } from "./voice-chat-audio-controls";

export const loadGoLiveDialog = () => import("./go-live-dialog");

export function ScreenShareControl({
  chat,
  compact = false,
  grouped = false,
  className,
}: {
  chat: VoiceChatSession;
  compact?: boolean;
  grouped?: boolean;
  className?: string;
}) {
  const supported = canShareScreen();
  const Hint = supported ? Tip : TapHint;
  const label = !supported
    ? "Screen sharing isn't available on this device"
    : chat.sharing
      ? "Stop streaming"
      : "Share your screen";
  const control = (
    <Hint label={label}>
      <Button
        type="button"
        variant="ghost"
        size={compact ? "icon-sm" : "icon-lg"}
        aria-label={label}
        aria-pressed={chat.sharing}
        aria-disabled={!supported || undefined}
        disabled={supported && (chat.status !== "live" || (chat.hostMuted && !chat.sharing))}
        className={cn(
          "rounded-md",
          !supported && "opacity-50",
          !compact && "size-10 pointer-coarse:size-11",
          chat.sharing && "bg-green-600/15 text-green-600 hover:bg-green-600/25 hover:text-green-600 dark:text-green-500",
        )}
        onPointerEnter={() => void loadGoLiveDialog()}
        onFocus={() => void loadGoLiveDialog()}
        onClick={() => {
          if (!supported) return;
          if (chat.sharing) void stopScreenShare();
          else void requestScreenShare();
        }}
      >
        {chat.sharing ? <ScreenShareOff /> : <ScreenShare />}
      </Button>
    </Hint>
  );
  if (grouped) return control;
  return <div className={cn(controlGroup, className)}>{control}</div>;
}
