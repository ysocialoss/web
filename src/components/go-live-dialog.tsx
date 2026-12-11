import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  SCREEN_SHARE_QUALITIES,
  formatBitrate,
  savedScreenShareQuality,
  type ScreenShareQualityId,
} from "@/lib/screen-share";
import { cancelScreenShare, confirmScreenShare } from "@/lib/voice-chat";

function surfaceLabel(track: MediaStreamTrack | undefined) {
  const surface = (track?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface;
  if (surface === "monitor") return "Your entire screen";
  if (surface === "window") return "A window";
  if (surface === "browser") return "A browser tab";
  return track?.label || "Your screen";
}

export default function GoLiveDialog({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null);
  const audioId = useId();
  const [quality, setQuality] = useState<ScreenShareQualityId>(savedScreenShareQuality);
  const hasAudio = stream.getAudioTracks().length > 0;
  const [audio, setAudio] = useState(hasAudio);
  const [starting, setStarting] = useState(false);
  const videoTrack = stream.getVideoTracks()[0];

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.srcObject = stream;
    return () => {
      element.srcObject = null;
    };
  }, [stream]);

  const goLive = async () => {
    setStarting(true);
    await confirmScreenShare({ quality, audio: audio && hasAudio });
  };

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
          <DialogDescription>Everyone in the call sees a small preview and can choose to watch.</DialogDescription>
        </DialogHeader>
        <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
          <video ref={video} autoPlay muted playsInline className="size-full object-contain" />
          <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-md bg-black/70 px-2 py-0.5 text-xs text-white">
            {surfaceLabel(videoTrack)}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">Stream quality</span>
          <RadioGroup
            aria-label="Stream quality"
            value={quality}
            onValueChange={(value) => setQuality(value as ScreenShareQualityId)}
            className="gap-0"
          >
            {SCREEN_SHARE_QUALITIES.map((option) => (
              <label
                key={option.id}
                className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-muted has-data-checked:bg-muted"
              >
                <RadioGroupItem value={option.id} className="mt-0.5" />
                <span className="min-w-0 text-sm leading-tight">
                  <span className="block font-medium">{option.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {option.hint}, up to {formatBitrate(option.bitrate)}
                  </span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </div>
        <div className="flex items-start justify-between gap-3 px-2">
          <label htmlFor={audioId} className="min-w-0 text-sm leading-tight">
            <span className="block font-medium">Share audio</span>
            <span className="block text-xs text-muted-foreground">
              {hasAudio
                ? "Viewers hear the sound of what you share."
                : "This source has no sound. Pick a tab or your entire screen and allow audio to share it."}
            </span>
          </label>
          <Switch id={audioId} checked={audio && hasAudio} disabled={!hasAudio} onCheckedChange={setAudio} />
        </div>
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
