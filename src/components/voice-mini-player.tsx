import { Mic, Pause, Play, X } from "lucide-react";
import { Link, useLocation } from "react-router";
import { IconButton } from "@/components/ui/icon-button";
import {
  pauseVoice,
  resumeVoice,
  stopVoice,
  useVoicePlayback,
} from "@/lib/voice-playback";
import { useVoiceChat } from "@/lib/voice-chat";
import { cn } from "@/lib/utils";

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function VoiceMiniPlayer() {
  const playback = useVoicePlayback();
  const { pathname } = useLocation();
  // The voice chat bar sits in the same spot, so the player moves up above it.
  const inVoiceChat = useVoiceChat().status !== "idle";
  const { track } = playback;
  if (!track || track.preview || pathname === track.href) return null;
  const progress =
    playback.duration > 0
      ? Math.min(100, (playback.position / playback.duration) * 100)
      : 0;
  const busy = playback.playing || playback.starting;
  return (
    <div
      role="region"
      aria-label="Voice message player"
      data-voice-mini-player=""
      className={cn(
        "fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto w-auto max-w-sm overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-lg transition-[bottom] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] animate-in fade-in-0 slide-in-from-bottom-2 motion-reduce:transition-none md:bottom-6 md:left-1/2 md:mx-0 md:-translate-x-1/2",
        inVoiceChat && "bottom-[calc(10rem+env(safe-area-inset-bottom))] md:bottom-[5.25rem]",
      )}
    >
      <div className="flex items-center gap-2 py-2 pr-2 pl-3">
        <IconButton
          label={busy ? "Pause voice message" : "Play voice message"}
          type="button"
          variant="secondary"
          size="icon-sm"
          className="rounded-full bg-foreground/10 hover:bg-foreground/15"
          onClick={() =>
            busy ? pauseVoice(track.id) : resumeVoice(track.id)
          }
        >
          {busy ? (
            <Pause className="fill-current" />
          ) : (
            <Play className="fill-current" />
          )}
        </IconButton>
        <Link
          to={track.href ?? "/"}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Mic
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1 truncate font-medium">
            {track.label}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {clock(playback.position)}
            {playback.duration > 0 ? ` / ${clock(playback.duration)}` : ""}
          </span>
        </Link>
        <IconButton
          label="Close voice message player"
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-full text-muted-foreground"
          onClick={stopVoice}
        >
          <X />
        </IconButton>
      </div>
      <div aria-hidden="true" className="h-0.5 bg-muted">
        <div className="h-full bg-green-500" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
