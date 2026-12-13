import { Volume1, Volume2, VolumeX } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { setVoiceVolume, useVoiceVolume, type VolumeChannel } from "@/lib/voice-volume";
import { cn } from "@/lib/utils";

function useShownVolume(channel: VolumeChannel) {
  const { level, muted } = useVoiceVolume(channel);
  const shown = muted ? 0 : level;
  return { shown, percent: Math.round(shown * 100) };
}

export function VolumeToggle({
  channel,
  open,
  onOpenChange,
  label,
  controls,
  className,
}: {
  channel: VolumeChannel;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  controls?: string;
  className?: string;
}) {
  const { shown } = useShownVolume(channel);
  const Icon = shown === 0 ? VolumeX : shown < 0.5 ? Volume1 : Volume2;
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      onClick={(event) => {
        event.stopPropagation();
        onOpenChange(!open);
      }}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-accent aria-expanded:text-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
    </button>
  );
}

export function VolumeSlider({
  channel,
  label,
  id,
  className,
}: {
  channel: VolumeChannel;
  label: string;
  id?: string;
  className?: string;
}) {
  const { percent } = useShownVolume(channel);
  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "flex min-w-0 items-center gap-2.5 animate-in fade-in-0 slide-in-from-top-1 duration-150 motion-reduce:animate-none",
        className,
      )}
    >
      <Slider
        thumbLabel={label}
        min={0}
        max={100}
        step={1}
        value={[percent]}
        onValueChange={(value) =>
          setVoiceVolume(channel, {
            level: (Array.isArray(value) ? value[0] : value) / 100,
            muted: false,
          })
        }
        className="min-w-0 flex-1 py-2 [&_[data-slot=slider-range]]:bg-foreground [&_[data-slot=slider-track]]:bg-foreground/20"
      />
      <span aria-hidden="true" className="w-8 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
        {percent}
      </span>
    </div>
  );
}
