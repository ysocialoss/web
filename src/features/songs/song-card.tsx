import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Disc3,
  Ellipsis,
  LoaderCircle,
  Pause,
  Play,
} from "lucide-react";
import { api, songCoverUrl, songPreviewUrl, type Song } from "@/lib/api";
import { pauseVoice, playVoice, useVoiceTrack } from "@/lib/voice-playback";
import { VolumeSlider, VolumeToggle } from "@/components/voice-volume-control";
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

type Entry = { id: string; name: string; url: string };

export function songEntries(song: Pick<Song, "links">): Entry[] {
  const known = providerOrder.filter((id) => song.links[id]);
  const rest = Object.keys(song.links).filter((id) => !knownProvider(id));
  return [...known, ...rest].flatMap((id) => {
    const url = song.links[id];
    return url ? [{ id, name: providerName(id), url }] : [];
  });
}

const firstPollMs = 15_000;
const lastPollMs = 5 * 60_000;

function useArrivingLinks(song: Song, watch: boolean) {
  const [update, setUpdate] = useState<Song | null>(null);
  const current = update && update.id === song.id && !song.linksResolved ? update : song;
  const waiting = watch && current.linksPending;
  useEffect(() => {
    if (!waiting) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = firstPollMs;
    const poll = async () => {
      try {
        const { song: next } = await api.getSong(song.id, controller.signal);
        setUpdate(next);
        if (!next.linksPending) return;
      } catch {
        if (controller.signal.aborted) return;
      }
      delay = Math.min(delay * 2, lastPollMs);
      timer = setTimeout(poll, delay);
    };
    timer = setTimeout(poll, delay);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [waiting, song.id]);
  return current;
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
      track: { id: trackId, preview: true, channel: "songs", label },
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

const tile =
  "grid size-7 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ProviderButton({ entry }: { entry: Entry }) {
  const logo = <ProviderLogo id={entry.id} className="size-6" />;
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
            {hidden.map((entry) => (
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
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function SongCard({
  song: given,
  playbackKey,
  compact = false,
  watchLinks = true,
  className,
}: {
  song: Song;
  playbackKey: string;
  compact?: boolean;
  watchLinks?: boolean;
  className?: string;
}) {
  const song = useArrivingLinks(given, watchLinks);
  const entries = song.linksPending ? [] : songEntries(song);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const volumeId = useId();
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
        <VolumeToggle channel="songs" label="Volume" open={volumeOpen} onOpenChange={setVolumeOpen} controls={volumeId} />
        <PreviewButton song={song} playbackKey={playbackKey} />
      </div>
      {volumeOpen && <VolumeSlider channel="songs" label="Volume" id={volumeId} className="mt-1.5" />}
      {entries.length > 0 && (
        <div className="mt-2">
          <ProviderRow entries={entries} />
        </div>
      )}
    </div>
  );
}
