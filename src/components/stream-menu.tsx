import { MonitorOff, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PopoverHeader, PopoverTitle } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { stopScreenShare, toggleWatch } from "@/lib/voice-chat";
import { setVoiceVolume, useVoiceVolume } from "@/lib/voice-volume";

export function StreamMenu({
  ownerId,
  name,
  local,
  watching,
  onClose,
}: {
  ownerId: string;
  name: string;
  local: boolean;
  watching: boolean;
  onClose: () => void;
}) {
  const { level, muted } = useVoiceVolume("streams");
  const percent = Math.round(level * 100);
  return (
    <>
      <PopoverHeader>
        <PopoverTitle className="truncate">{local ? "Your stream" : `${name}'s stream`}</PopoverTitle>
      </PopoverHeader>
      {local ? (
        <Button
          type="button"
          variant="ghost"
          className="-mx-1 justify-start gap-2 text-destructive hover:text-destructive"
          onClick={() => {
            onClose();
            void stopScreenShare();
          }}
        >
          <MonitorOff />
          Stop sharing
        </Button>
      ) : (
        <>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={muted}
              data-stream-mute
              onCheckedChange={(checked) => setVoiceVolume("streams", { level, muted: checked === true })}
            />
            Mute all stream audio
          </label>
          <div className="flex items-center gap-2">
            {muted || percent === 0 ? <VolumeX className="size-4 shrink-0 text-muted-foreground" /> : <Volume2 className="size-4 shrink-0 text-muted-foreground" />}
            <Slider
              min={0}
              max={100}
              step={1}
              value={[muted ? 0 : percent]}
              thumbLabel="Stream volume"
              onValueChange={(value) => {
                const next = (Array.isArray(value) ? value[0] : value) / 100;
                setVoiceVolume("streams", { level: next, muted: next === 0 ? muted : false });
              }}
            />
            <span className="w-9 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{muted ? "Muted" : `${percent}%`}</span>
          </div>
          {watching && (
            <Button
              type="button"
              variant="ghost"
              data-stop-watching={ownerId}
              className="-mx-1 justify-start gap-2"
              onClick={() => {
                onClose();
                toggleWatch(ownerId, false);
              }}
            >
              <MonitorOff />
              Stop watching
            </Button>
          )}
        </>
      )}
    </>
  );
}
