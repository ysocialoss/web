import { Volume1, Volume2, VolumeX } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { setVoiceVolume, useVoiceVolume } from "@/lib/voice-volume";
import { cn } from "@/lib/utils";

function VolumeIcon({ level }: { level: number }) {
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return <Icon aria-hidden="true" />;
}

export function VoiceVolumeControl({ className }: { className?: string }) {
  const { level, muted } = useVoiceVolume();
  const shown = muted ? 0 : level;
  const percent = Math.round(shown * 100);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <IconButton
            type="button"
            variant="ghost"
            size="icon-sm"
            label={`Voice volume, ${muted ? "muted" : `${percent}%`}`}
            className={cn("shrink-0 rounded-full text-muted-foreground", className)}
          />
        }
      >
        <VolumeIcon level={shown} />
      </PopoverTrigger>
      <PopoverContent align="end" side="top" sideOffset={8} className="w-56 p-2">
        <PopoverTitle className="sr-only">Voice volume</PopoverTitle>
        <div className="flex items-center gap-2">
          <IconButton
            type="button"
            variant="ghost"
            size="icon-sm"
            label={muted ? "Unmute voice messages" : "Mute voice messages"}
            className="shrink-0 rounded-full"
            onClick={() => setVoiceVolume({ level, muted: !muted })}
          >
            <VolumeIcon level={shown} />
          </IconButton>
          <Slider
            thumbLabel="Voice volume"
            min={0}
            max={100}
            step={1}
            value={[percent]}
            onValueChange={(value) => {
              const next = (Array.isArray(value) ? value[0] : value) / 100;
              setVoiceVolume({ level: next, muted: false });
            }}
            className="min-w-0 flex-1"
          />
          <span className="w-9 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {percent}%
          </span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
