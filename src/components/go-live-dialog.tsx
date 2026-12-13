import { MonitorUp } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { TapHint } from "./voice-chat-audio-controls";
import {
  SCREEN_SHARE_QUALITIES,
  savedScreenShareQuality,
  shareSourceName,
  type ScreenShareQuality,
  type ScreenShareQualityId,
} from "@/lib/screen-share";
import { cancelScreenShare, confirmScreenShare } from "@/lib/voice-chat";

function qualityLabel(option: ScreenShareQuality) {
  return option.height >= 720 ? `${option.height}p${option.fps}` : `${option.height}p`;
}

function surfaceLabel(track: MediaStreamTrack | undefined) {
  const surface = (track?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface;
  return shareSourceName(surface, track?.label);
}

const noAudioHint = typeof navigator !== "undefined" && /firefox/i.test(navigator.userAgent)
  ? "Firefox can't share sound from your screen yet. Use Chrome or Edge to stream with audio."
  : "This source has no sound. Pick a tab or your entire screen and allow audio.";

export default function GoLiveDialog({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const audioId = useId();
  const [quality, setQuality] = useState<ScreenShareQualityId>(savedScreenShareQuality);
  const hasAudio = stream.getAudioTracks().length > 0;
  const [audio, setAudio] = useState(hasAudio);
  const [starting, setStarting] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const videoTrack = stream.getVideoTracks()[0];

  const preview = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (!element || !videoTrack) return;
    element.srcObject = new MediaStream([videoTrack]);
    void element.play().catch(() => undefined);
    return () => {
      element.srcObject = null;
      video.current = null;
    };
  }, [videoTrack]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const element = video.current;
      if (!element || !element.videoWidth || element.readyState < 2) setUnavailable(true);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [videoTrack]);

  const goLive = async () => {
    setStarting(true);
    await confirmScreenShare({ quality, audio: audio && hasAudio });
  };

  const audioRow = (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={audioId} className="text-sm font-medium">
        Share audio
      </label>
      <Switch id={audioId} checked={audio && hasAudio} disabled={!hasAudio} onCheckedChange={setAudio} className={cn(!hasAudio && "pointer-events-none")} />
    </div>
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !starting) cancelScreenShare();
      }}
    >
      <DialogContent className="sm:max-w-md" data-testid="go-live-dialog">
        <DialogHeader>
          <DialogTitle>Share your screen</DialogTitle>
        </DialogHeader>
        <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
          <video
            ref={preview}
            muted
            autoPlay
            playsInline
            data-go-live-preview=""
            className="size-full object-contain"
            onLoadedData={() => setUnavailable(false)}
            onResize={() => setUnavailable(false)}
          />
          {unavailable && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted px-4 text-center text-sm text-muted-foreground">
              <MonitorUp className="size-6" />
              Preview unavailable. Sharing still works.
            </div>
          )}
          <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-md bg-black/70 px-2 py-0.5 text-xs text-white">
            {surfaceLabel(videoTrack)}
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Quality</span>
          <ToggleGroup
            aria-label="Stream quality"
            variant="outline"
            size="sm"
            spacing={1}
            value={[quality]}
            onValueChange={(value) => {
              const next = value[0] as ScreenShareQualityId | undefined;
              if (next) setQuality(next);
            }}
            className="w-full"
          >
            {SCREEN_SHARE_QUALITIES.map((option) => (
              <ToggleGroupItem
                key={option.id}
                value={option.id}
                data-quality={option.id}
                className="flex-1 px-1 tabular-nums"
              >
                {qualityLabel(option)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {hasAudio ? audioRow : <TapHint className="relative block" label={noAudioHint}>{audioRow}</TapHint>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={starting} onClick={cancelScreenShare}>
            Cancel
          </Button>
          <Button type="button" disabled={starting} onClick={() => void goLive()}>
            {starting && <Spinner />}
            Go Live
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
