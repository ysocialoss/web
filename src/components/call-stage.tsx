import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Eye, Maximize, Minimize, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { gridLayout } from "@/lib/screen-share";
import { cn } from "@/lib/utils";
import {
  attachStream,
  toggleWatch,
  type VoiceChatPerson,
  type VoiceChatSession,
  type VoiceChatStream,
} from "@/lib/voice-chat";
import { RingingAvatar } from "./ringing-tile";
import { SpeakerAvatar } from "./speaker-avatar";
import { Tip } from "./voice-chat-audio-controls";
import { PersonBadges, PersonPopover } from "./voice-chat-person";

type Ringing = { id: string; displayName: string; handle: string; avatarUrl: string | null };

type Tile =
  | {
      key: string;
      kind: "stream";
      stream: VoiceChatStream;
      owner: VoiceChatPerson | undefined;
      watching: boolean;
      viewers: VoiceChatPerson[];
    }
  | { key: string; kind: "person"; person: VoiceChatPerson }
  | { key: string; kind: "ringing"; user: Ringing };

const GAP = 8;
const ASPECT = 16 / 9;
const avatarSize = "size-[min(38cqh,6rem)] [&_[data-slot=avatar-fallback]]:text-[min(12cqh,1.5rem)]";

function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      setSize((before) => (before.width === width && before.height === height ? before : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function NameTag({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return (
    <span className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md bg-black/60 px-2 py-0.5 text-xs text-white">
      {live && <span className="rounded-sm bg-red-600 px-1 text-[0.625rem] leading-4 font-bold tracking-wide">LIVE</span>}
      <span className="truncate">{children}</span>
    </span>
  );
}

const barButton = "rounded-md bg-black/60 text-white hover:bg-black/80 hover:text-white";

function Viewers({ viewers }: { viewers: VoiceChatPerson[] }) {
  const label = viewers.length === 1 ? "1 person is watching" : `${viewers.length} people are watching`;
  return (
    <Popover>
      <Tip label="Viewers">
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={label}
              data-stream-viewers={viewers.length}
              className={cn(barButton, "h-8 gap-1 px-2 tabular-nums")}
              onClick={(event) => event.stopPropagation()}
            >
              <Eye />
              {viewers.length}
            </Button>
          }
        />
      </Tip>
      <PopoverContent side="top" align="end" sideOffset={8} className="w-64 gap-2 p-2" onClick={(event) => event.stopPropagation()}>
        <span className="px-1 text-xs font-medium text-muted-foreground">Watching your stream</span>
        {viewers.length === 0 ? (
          <span className="px-1 pb-1 text-sm text-muted-foreground">Nobody is watching yet.</span>
        ) : (
          <ul aria-label="Viewers" className="flex max-h-60 flex-col gap-0.5 overflow-y-auto">
            {viewers.map((viewer) => (
              <li key={viewer.id} className="flex items-center gap-2 rounded-md px-1 py-1" data-stream-viewer={viewer.id}>
                <Avatar userId={viewer.id} hatless className="size-6">
                  {viewer.avatarUrl && <AvatarImage src={viewer.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                  <AvatarFallback className="text-[0.55rem]">{viewer.name.slice(0, 2)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 truncate text-sm">{viewer.name}</span>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

function canGoFullscreen() {
  return document.fullscreenEnabled || "webkitEnterFullscreen" in HTMLVideoElement.prototype;
}

function useTileFullscreen(anchor: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const update = () => {
      const tile = anchor.current?.closest("[data-call-tile]");
      setActive(Boolean(tile) && document.fullscreenElement === tile);
    };
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [anchor]);
  return active;
}

const PersonTile = memo(function PersonTile({
  person,
  chat,
  host,
}: {
  person: VoiceChatPerson;
  chat: VoiceChatSession;
  host: boolean;
}) {
  const talking = person.speaking && !person.muted && !person.mutedForMe;
  const flagged = person.muted || person.deafened || person.mutedForMe || person.hostMuted;
  return (
    <>
      <div className={cn("pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-transparent ring-inset transition-shadow", talking && "ring-green-500")} />
      <PersonPopover person={person} chat={chat} host={host}>
        <button
          type="button"
          aria-label={person.local ? "You" : person.name}
          data-voice-chat-tile={person.id}
          className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => event.stopPropagation()}
        >
          <SpeakerAvatar person={person} className={cn("ring-offset-muted", avatarSize)} />
        </button>
      </PersonPopover>
      <NameTag>{person.local ? `${person.name} (you)` : person.name}</NameTag>
      {flagged && (
        <span className="absolute right-2 bottom-2 rounded-md bg-black/60 p-1 text-white [&_svg]:size-3.5">
          <PersonBadges person={person} />
        </span>
      )}
    </>
  );
});

const StreamTile = memo(function StreamTile({
  stream,
  owner,
  watching,
  viewers,
  onFocus,
}: {
  stream: VoiceChatStream;
  owner: VoiceChatPerson | undefined;
  watching: boolean;
  viewers: VoiceChatPerson[];
  onFocus: (key: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const fullscreen = useTileFullscreen(bar);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    const tile = bar.current?.closest<HTMLElement>("[data-call-tile]");
    if (tile && document.fullscreenEnabled) void tile.requestFullscreen().catch(() => undefined);
    else (video.current as FullscreenVideo | null)?.webkitEnterFullscreen?.();
  };
  const visible = stream.local || stream.ready;
  const watched = stream.local || watching;
  const name = owner ? (owner.local ? `${owner.name} (you)` : owner.name) : "Someone";
  useEffect(() => {
    const element = video.current;
    if (!element || !visible) return;
    return attachStream(stream.ownerId, element);
  }, [stream.ownerId, visible]);
  return (
    <>
      {visible ? (
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          data-stream-video={stream.ownerId}
          className={cn("size-full bg-black object-contain transition-opacity", !watched && "opacity-40")}
        />
      ) : (
        <Avatar userId={stream.ownerId} hatless className={cn("opacity-60", avatarSize)}>
          {owner?.avatarUrl && <AvatarImage src={owner.avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <AvatarFallback>{name.slice(0, 2)}</AvatarFallback>
        </Avatar>
      )}
      {!watched && (
        <Button
          type="button"
          size="sm"
          data-watch-stream={stream.ownerId}
          className="absolute inset-0 m-auto h-9 w-fit rounded-lg bg-white/15 px-4 text-white backdrop-blur hover:bg-white/25"
          onClick={(event) => {
            event.stopPropagation();
            toggleWatch(stream.ownerId, true);
            onFocus(`stream:${stream.ownerId}`);
          }}
        >
          Watch Stream
        </Button>
      )}
      <NameTag live>{name}</NameTag>
      <div
        ref={bar}
        className={cn(
          "absolute right-2 bottom-2 flex items-center gap-1 transition-opacity pointer-coarse:opacity-100",
          !fullscreen && "opacity-0 group-hover/tile:opacity-100 group-focus-within/tile:opacity-100 has-data-popup-open:opacity-100",
        )}
      >
        {stream.local && <Viewers viewers={viewers} />}
        {watched && visible && canGoFullscreen() && (
          <Tip label={fullscreen ? "Exit full screen" : "Full screen"}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={fullscreen ? "Exit full screen" : `Show ${name}'s stream full screen`}
              data-stream-fullscreen={stream.ownerId}
              className={barButton}
              onClick={(event) => {
                event.stopPropagation();
                toggleFullscreen();
              }}
            >
              {fullscreen ? <Minimize /> : <Maximize />}
            </Button>
          </Tip>
        )}
      </div>
      {watching && !stream.local && (
        <div className="absolute top-2 right-2 opacity-0 transition-opacity group-hover/tile:opacity-100 group-focus-within/tile:opacity-100 pointer-coarse:opacity-100">
          <Tip label="Stop watching">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Stop watching ${name}`}
              className={barButton}
              onClick={(event) => {
                event.stopPropagation();
                toggleWatch(stream.ownerId, false);
              }}
            >
              <X />
            </Button>
          </Tip>
        </div>
      )}
    </>
  );
});

function TileFrame({
  tile,
  focused,
  style,
  onToggle,
  children,
}: {
  tile: Tile;
  focused: boolean;
  style: CSSProperties;
  onToggle: (key: string) => void;
  children: ReactNode;
}) {
  const label =
    tile.kind === "stream"
      ? `${tile.owner?.name ?? "Someone"}'s stream`
      : tile.kind === "person"
        ? tile.person.local ? "You" : tile.person.name
        : tile.user.displayName || tile.user.handle;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={focused ? `Show everyone, ${label} is focused` : `Focus ${label}`}
      aria-pressed={focused}
      data-call-tile={tile.key}
      style={style}
      className={cn(
        "group/tile relative grid shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl outline-none [container-type:size] focus-visible:ring-2 focus-visible:ring-ring",
        tile.kind === "stream" ? "bg-black" : "bg-muted",
      )}
      onClick={() => {
        if (!document.fullscreenElement) onToggle(tile.key);
      }}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onToggle(tile.key);
      }}
    >
      {children}
    </div>
  );
}

export default function CallStage({
  chat,
  host,
  ringing = [],
  className,
}: {
  chat: VoiceChatSession;
  host: boolean;
  ringing?: Ringing[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(ref);
  const [focused, setFocused] = useState<string | null>(null);
  const toggle = useCallback((key: string) => setFocused((current) => (current === key ? null : key)), []);
  const focusOn = useCallback((key: string) => setFocused(key), []);
  const people = useMemo(() => new Map(chat.people.map((person) => [person.id, person])), [chat.people]);
  const viewersOf = useMemo(() => {
    const viewers = new Map<string, VoiceChatPerson[]>();
    for (const stream of chat.streams)
      viewers.set(stream.ownerId, chat.people.filter((person) => !person.local && person.watching.includes(stream.ownerId)));
    return viewers;
  }, [chat.people, chat.streams]);
  const tiles: Tile[] = [
    ...chat.streams.map((stream): Tile => ({
      key: `stream:${stream.ownerId}`,
      kind: "stream",
      stream,
      owner: people.get(stream.ownerId),
      watching: chat.watching.includes(stream.ownerId),
      viewers: viewersOf.get(stream.ownerId) ?? [],
    })),
    ...chat.people.map((person): Tile => ({ key: `person:${person.id}`, kind: "person", person })),
    ...ringing.map((user): Tile => ({ key: `ringing:${user.id}`, kind: "ringing", user })),
  ];
  const focus = focused !== null && tiles.some((tile) => tile.key === focused) ? focused : null;

  const content = (tile: Tile) => {
    if (tile.kind === "person") return <PersonTile person={tile.person} chat={chat} host={host} />;
    if (tile.kind === "ringing")
      return (
        <>
          <RingingAvatar user={tile.user} className={cn("ring-offset-muted", avatarSize)} />
          <NameTag>{tile.user.displayName || tile.user.handle}</NameTag>
        </>
      );
    return (
      <StreamTile
        stream={tile.stream}
        owner={tile.owner}
        watching={tile.watching}
        viewers={tile.viewers}
        onFocus={focusOn}
      />
    );
  };

  const frame = (tile: Tile, style: CSSProperties) => (
    <TileFrame key={tile.key} tile={tile} focused={focus === tile.key} style={style} onToggle={toggle}>
      {content(tile)}
    </TileFrame>
  );

  let body: ReactNode = null;
  if (width > 0 && height > 0) {
    if (focus) {
      const main = tiles.find((tile) => tile.key === focus)!;
      const others = tiles.filter((tile) => tile.key !== focus);
      const stripHeight = others.length ? Math.round(Math.min(120, Math.max(56, height * 0.18))) : 0;
      const mainHeight = Math.max(0, height - (others.length ? stripHeight + GAP : 0));
      const mainWidth = Math.min(width, Math.floor(mainHeight * ASPECT));
      body = (
        <div className="flex size-full flex-col items-center" style={{ gap: GAP }}>
          {frame(main, { width: mainWidth, height: Math.floor(mainWidth / ASPECT) || mainHeight })}
          {others.length > 0 && (
            <div className="flex max-w-full overflow-x-auto overscroll-x-contain" style={{ gap: GAP, height: stripHeight }}>
              {others.map((tile) => frame(tile, { width: Math.round(stripHeight * ASPECT), height: stripHeight }))}
            </div>
          )}
        </div>
      );
    } else {
      const layout = gridLayout(tiles.length, width, height, GAP, ASPECT);
      body = (
        <div className="flex size-full flex-wrap content-center items-center justify-center" style={{ gap: GAP }}>
          {tiles.map((tile) => frame(tile, { width: layout.tileWidth, height: layout.tileHeight }))}
        </div>
      );
    }
  }

  return (
    <div
      ref={ref}
      aria-label="In this call"
      data-call-stage={focus ? "focus" : "grid"}
      className={cn("relative min-h-0 flex-1 overflow-hidden", className)}
    >
      {body}
    </div>
  );
}
