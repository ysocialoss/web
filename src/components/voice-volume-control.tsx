import { Volume1, Volume2, VolumeX } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Slider } from "@/components/ui/slider";
import { setVoiceVolume, useVoiceVolume } from "@/lib/voice-volume";
import { cn } from "@/lib/utils";

function VolumeIcon({ level }: { level: number }) {
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return <Icon aria-hidden="true" />;
}

export function VoiceVolumeControl({ className }: { className?: string }) {
  const { level, muted } = useVoiceVolume("voice");
  const shown = muted ? 0 : level;
  const percent = Math.round(shown * 100);
  return (
    <div
      role="group"
      aria-label="Voice volume"
      className={cn("flex shrink-0 items-center gap-1", className)}
    >
      <IconButton
        type="button"
        variant="ghost"
        size="icon-sm"
        label={muted ? "Unmute voice messages" : "Mute voice messages"}
        className="shrink-0 rounded-full text-muted-foreground"
        onClick={() => setVoiceVolume("voice", { level, muted: !muted })}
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
          setVoiceVolume("voice", { level: next, muted: false });
        }}
        className="data-horizontal:w-12 sm:data-horizontal:w-16 [&_[data-slot=slider-range]]:bg-green-500 [&_[data-slot=slider-track]]:bg-foreground/20"
      />
    </div>
  );
}
