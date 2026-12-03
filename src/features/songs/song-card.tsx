import { useLayoutEffect, useRef, useState } from "react";
import {
  Disc3,
  Ellipsis,
  LoaderCircle,
  Pause,
  Play,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { songCoverUrl, songPreviewUrl, type Song } from "@/lib/api";
import { pauseVoice, playVoice, useVoiceTrack } from "@/lib/voice-playback";
import { setVoiceVolume, useVoiceVolume } from "@/lib/voice-volume";
import { Popover } from "@base-ui/react/popover";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MarqueeText } from "./marquee-text";
import {
  knownProvider,
  ProviderLogo,
  providerName,
  providerOrder,
} from "./provider-logos";

const previewSeconds = 30;
const slot = 28;
const gap = 4;

type Entry = { id: string; name: string; url: string | null };

export function songEntries(
  song: Pick<Song, "links" | "linksResolved">,
): Entry[] {
  const known = providerOrder.filter((id) => song.links[id]);
  const rest = Object.keys(song.links).filter((id) => !knownProvider(id));
  const live = [...known, ...rest].map((id) => ({
    id,
    name: providerName(id),
    url: song.links[id] ?? null,
  }));
  if (song.linksResolved) return live;
  const locked = providerOrder
    .filter((id) => !song.links[id])
    .map((id) => ({ id, name: providerName(id), url: null }));
  const rank = (id: string) =>
    providerOrder.includes(id)
      ? providerOrder.indexOf(id)
      : providerOrder.length;
  return [...live, ...locked].sort((a, b) => rank(a.id) - rank(b.id));
}

function Cover({
  song,
  className,
}: {
  song: Pick<Song, "coverMd5">;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const small = songCoverUrl(song.coverMd5, 120);
  const large = songCoverUrl(song.coverMd5, 250);
  return (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden rounded-lg bg-muted",
        className,
      )}
    >
      {small && !failed ? (
        <img
          src={small}
          srcSet={`${small} 1x, ${large} 2x`}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span className="grid size-full place-items-center text-muted-foreground">
          <Disc3 aria-hidden="true" className="size-1/2" />
        </span>
      )}
    </span>
  );
}

function PreviewButton({
  song,
  playbackKey,
}: {
  song: Song;
  playbackKey: string;
}) {
  const trackId = `song:${playbackKey}:${song.id}`;
  const playback = useVoiceTrack(trackId);
  const playing = playback.playing || playback.starting;
  const length = playback.duration > 0 ? playback.duration : previewSeconds;
  const progress = Math.min(1, playback.position / length);
  const label = `${song.title} by ${song.artist}`;
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  function toggle() {
    if (playing) {
      pauseVoice(trackId);
      return;
    }
    playVoice({
      track: { id: trackId, preview: true, label },
      src: songPreviewUrl(song.id),
    });
  }
  const button = (
    <button
      type="button"
      disabled={!song.hasPreview}
      aria-label={
        playing ? `Pause preview of ${label}` : `Play preview of ${label}`
      }
      aria-pressed={playing}
      onClick={toggle}
      className="group/play relative grid size-10 shrink-0 place-items-center rounded-full text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg
        viewBox="0 0 40 40"
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90"
      >
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="2.5"
          className="stroke-foreground/15"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="stroke-foreground transition-[stroke-dashoffset] duration-200 ease-linear"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
        />
      </svg>
      {playback.starting && !playback.playing ? (
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      ) : playing ? (
        <Pause aria-hidden="true" className="size-4 fill-current" />
      ) : (
        <Play
          aria-hidden="true"
          className="size-4 translate-x-px fill-current"
        />
      )}
    </button>
  );
  if (song.hasPreview) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="shrink-0" tabIndex={0} />}>
        {button}
      </TooltipTrigger>
      <TooltipContent>No preview available</TooltipContent>
    </Tooltip>
  );
}

function VolumeControl() {
  const { level, muted } = useVoiceVolume();
  const shown = muted ? 0 : level;
  const percent = Math.round(shown * 100);
  const Icon = shown === 0 ? VolumeX : shown < 0.5 ? Volume1 : Volume2;
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Volume"
        data-testid="song-volume"
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon aria-hidden="true" className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="top"
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="isolate z-50"
        >
          <Popover.Popup
            aria-label="Volume"
            className="flex w-56 max-w-[calc(100vw-1rem)] origin-(--transform-origin) items-center gap-2 rounded-lg bg-popover p-2 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden"
          >
            <button
              type="button"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => setVoiceVolume({ level, muted: !muted })}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon aria-hidden="true" className="size-4" />
            </button>
            <Slider
              thumbLabel="Volume"
              min={0}
              max={100}
              step={1}
              value={[percent]}
              onValueChange={(value) =>
                setVoiceVolume({
                  level: (Array.isArray(value) ? value[0] : value) / 100,
                  muted: false,
                })
              }
              className="min-w-0 flex-1 [&_[data-slot=slider-range]]:bg-foreground [&_[data-slot=slider-track]]:bg-foreground/20"
            />
            <span
              aria-hidden="true"
              className="w-8 shrink-0 text-right text-xs text-muted-foreground tabular-nums"
            >
              {percent}
            </span>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const tile =
  "grid size-7 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ProviderButton({ entry }: { entry: Entry }) {
  const logo = <ProviderLogo id={entry.id} className="size-6" />;
  if (entry.url)
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <a
              href={entry.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open on ${entry.name}`}
              data-provider={entry.id}
              className={cn(
                tile,
                "transition-transform hover:scale-110 active:scale-95",
              )}
            />
          }
        >
          {logo}
        </TooltipTrigger>
        <TooltipContent>{entry.name}</TooltipContent>
      </Tooltip>
    );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${entry.name}, coming soon`}
            data-provider={entry.id}
            data-locked=""
            onClick={(event) => event.preventDefault()}
            className={cn(tile, "cursor-not-allowed opacity-45 grayscale")}
          />
        }
      >
        {logo}
      </TooltipTrigger>
      <TooltipContent>Soon</TooltipContent>
    </Tooltip>
  );
}

function ProviderRow({ entries }: { entries: Entry[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(entries.length);
  useLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    const measure = () =>
      setCapacity(
        Math.max(1, Math.floor((box.clientWidth + gap) / (slot + gap))),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const overflowing = entries.length > capacity;
  const shown = overflowing
    ? entries.slice(0, Math.max(0, capacity - 1))
    : entries;
  const hidden = overflowing ? entries.slice(shown.length) : [];
  return (
    <div
      ref={row}
      className={cn(
        "flex h-7 min-w-0 items-center gap-1",
        overflowing && "justify-between",
      )}
      data-testid="song-providers"
    >
      {shown.map((entry) => (
        <ProviderButton key={entry.id} entry={entry} />
      ))}
      {hidden.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${hidden.length} more services`}
            className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Ellipsis aria-hidden="true" className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-52">
            {hidden.map((entry) =>
              entry.url ? (
                <DropdownMenuItem
                  key={entry.id}
                  render={
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-provider={entry.id}
                    />
                  }
                >
                  <ProviderLogo id={entry.id} className="size-5" />
                  {entry.name}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  key={entry.id}
                  disabled
                  data-provider={entry.id}
                >
                  <ProviderLogo id={entry.id} className="size-5 grayscale" />
                  {entry.name}
                  <span className="ml-auto text-xs text-muted-foreground">
                    Soon
                  </span>
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function SongCard({
  song,
  playbackKey,
  compact = false,
  className,
}: {
  song: Song;
  playbackKey: string;
  compact?: boolean;
  className?: string;
}) {
  const entries = songEntries(song);
  return (
    <div
      data-testid="song-card"
      className={cn(
        "mt-2 w-full min-w-0 rounded-xl border border-border bg-card/60 p-2.5 sm:p-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Cover
          song={song}
          className={compact ? "size-11" : "size-12 sm:size-14"}
        />
        <div className="min-w-0 flex-1">
          <MarqueeText className="text-sm leading-5 font-semibold">
            {song.title}
          </MarqueeText>
          <p className="flex min-w-0 items-center gap-1.5 text-sm leading-5 text-muted-foreground">
            <span className="truncate">{song.artist}</span>
            {song.explicit && (
              <span
                title="Explicit"
                aria-label="Explicit"
                className="grid size-4 shrink-0 place-items-center rounded-[3px] bg-muted-foreground/25 text-[10px] leading-none font-bold"
              >
                E
              </span>
            )}
          </p>
        </div>
        <VolumeControl />
        <PreviewButton song={song} playbackKey={playbackKey} />
      </div>
      {entries.length > 0 && (
        <div className="mt-2">
          <ProviderRow entries={entries} />
        </div>
      )}
    </div>
  );
}
