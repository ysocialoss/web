import { MonitorUp } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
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
  type ScreenShareQuality,
  type ScreenShareQualityId,
} from "@/lib/screen-share";
import { cancelScreenShare, confirmScreenShare, screenSharePreview } from "@/lib/voice-chat";

function qualityLabel(option: ScreenShareQuality) {
  return option.height >= 720 ? `${option.height}p${option.fps}` : `${option.height}p`;
}

function surfaceLabel(track: MediaStreamTrack | undefined) {
  const surface = (track?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface;
  if (surface === "monitor") return "Your entire screen";
  if (surface === "window") return "A window";
  if (surface === "browser") return "A browser tab";
  return track?.label || "Your screen";
}

export default function GoLiveDialog({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLDivElement>(null);
  const audioId = useId();
  const [quality, setQuality] = useState<ScreenShareQualityId>(savedScreenShareQuality);
  const hasAudio = stream.getAudioTracks().length > 0;
  const [audio, setAudio] = useState(hasAudio);
  const [starting, setStarting] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const videoTrack = stream.getVideoTracks()[0];

  useEffect(() => {
    const holder = video.current;
    const element = screenSharePreview();
    if (!holder || !element) return;
    element.className = "size-full object-contain";
    holder.append(element);
    void element.play().catch(() => undefined);
    const timer = window.setTimeout(() => {
      if (!element.videoWidth || element.readyState < 2) setUnavailable(true);
    }, 2000);
    const ready = () => setUnavailable(false);
    element.addEventListener("loadeddata", ready);
    element.addEventListener("resize", ready);
    return () => {
      window.clearTimeout(timer);
      element.removeEventListener("loadeddata", ready);
      element.removeEventListener("resize", ready);
      element.remove();
    };
  }, [stream]);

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
          <div ref={video} className="size-full" />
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
        {hasAudio ? audioRow : <TapHint className="relative block" label="This source has no sound. Pick a tab or your entire screen and allow audio.">{audioRow}</TapHint>}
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
