import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Eye, Maximize, Minimize, MoreHorizontal } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { NO_ZOOM, clampZoom, fitAspect, gridLayout, pinchZoom, zoomAt, type Point, type Zoom } from "@/lib/screen-share";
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
import { StreamMenu } from "./stream-menu";
import { PersonBadges, PersonPanel } from "./voice-chat-person";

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

const TileMenuContext = createContext<() => void>(() => undefined);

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
    <span className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-sm bg-black/60 px-2 py-0.5 text-xs text-white">
      {live && <span className="rounded-[2px] bg-red-600 px-1 text-[0.625rem] leading-4 font-bold tracking-wide">LIVE</span>}
      <span className="truncate">{children}</span>
    </span>
  );
}

const barButton = "rounded-sm bg-black/60 text-white hover:bg-black/80 hover:text-white";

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

const PersonTile = memo(function PersonTile({ person }: { person: VoiceChatPerson }) {
  const openMenu = useContext(TileMenuContext);
  const talking = person.speaking && !person.muted && !person.mutedForMe;
  const flagged = person.muted || person.deafened || person.mutedForMe || person.hostMuted;
  return (
    <>
      <div className={cn("pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-transparent ring-inset transition-shadow", talking && "ring-green-500")} />
      <button
        type="button"
        aria-label={person.local ? "You" : person.name}
        data-voice-chat-tile={person.id}
        className="relative rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={(event) => {
          event.stopPropagation();
          openMenu();
        }}
      >
        <SpeakerAvatar person={person} className={cn("ring-offset-muted", avatarSize)} />
      </button>
      <NameTag>{person.local ? `${person.name} (you)` : person.name}</NameTag>
      {flagged && (
        <span className="absolute right-2 bottom-2 rounded-sm bg-black/60 p-1 text-white [&_svg]:size-3.5">
          <PersonBadges person={person} />
        </span>
      )}
    </>
  );
});

const STREAM_KEY = "stream:";

const StreamTile = memo(function StreamTile({
  stream,
  owner,
  watching,
  viewers,
  onFocus,
  onAspect,
}: {
  stream: VoiceChatStream;
  owner: VoiceChatPerson | undefined;
  watching: boolean;
  viewers: VoiceChatPerson[];
  onFocus: (key: string) => void;
  onAspect: (ownerId: string, aspect: number) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ start: Zoom; from: Point; distance: number } | null>(null);
  const pinched = useRef(false);
  const [zoom, setZoom] = useState<Zoom>(NO_ZOOM);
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
  const zoomable = watched && visible;
  const name = owner ? (owner.local ? `${owner.name} (you)` : owner.name) : "Someone";
  useEffect(() => {
    const element = video.current;
    if (!element || !visible) return;
    const report = () => {
      if (element.videoWidth > 0 && element.videoHeight > 0) onAspect(stream.ownerId, element.videoWidth / element.videoHeight);
    };
    element.addEventListener("loadedmetadata", report);
    element.addEventListener("resize", report);
    report();
    const detach = attachStream(stream.ownerId, element);
    return () => {
      element.removeEventListener("loadedmetadata", report);
      element.removeEventListener("resize", report);
      detach();
    };
  }, [stream.ownerId, visible, onAspect]);
  useEffect(() => {
    const element = surface.current;
    if (!element || !zoomable) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      setZoom((current) =>
        zoomAt(current, event.deltaY * unit, event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height),
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    const observer = new ResizeObserver(() => setZoom(NO_ZOOM));
    observer.observe(element);
    return () => {
      element.removeEventListener("wheel", onWheel);
      observer.disconnect();
    };
  }, [zoomable]);
  const view = zoomable ? zoom : NO_ZOOM;
  const zoomed = view.scale > 1;
  const local = (element: HTMLElement, x: number, y: number): Point => {
    const rect = element.getBoundingClientRect();
    return { x: x - rect.left, y: y - rect.top };
  };
  const twoFingers = (element: HTMLElement) => {
    const [a, b] = [...pointers.current.values()];
    const from = local(element, (a.x + b.x) / 2, (a.y + b.y) / 2);
    return { from, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" && zoomable) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      event.currentTarget.setPointerCapture(event.pointerId);
      if (pointers.current.size === 2) {
        drag.current = null;
        dragged.current = true;
        pinched.current = true;
        pinch.current = { start: view, ...twoFingers(event.currentTarget) };
        return;
      }
      if (pointers.current.size > 2) return;
    }
    if (!zoomed || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = pinch.current;
    if (gesture && pointers.current.size === 2) {
      const now = twoFingers(event.currentTarget);
      const rect = event.currentTarget.getBoundingClientRect();
      setZoom(pinchZoom(gesture.start, gesture.from, gesture.distance, now.from, now.distance, rect.width, rect.height));
      return;
    }
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    start.moved = true;
    start.x = event.clientX;
    start.y = event.clientY;
    const rect = event.currentTarget.getBoundingClientRect();
    setZoom((current) => clampZoom({ ...current, x: current.x + dx, y: current.y + dy }, rect.width, rect.height));
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pinched.current) {
      if (pointers.current.size < 2) pinch.current = null;
      drag.current = null;
      dragged.current = true;
      if (pointers.current.size > 0) return;
      pinched.current = false;
      window.setTimeout(() => (dragged.current = false), 350);
      return;
    }
    dragged.current = drag.current?.moved ?? false;
    drag.current = null;
  };
  return (
    <>
      {visible ? (
        <div
          ref={surface}
          className={cn("absolute inset-0 touch-none overflow-hidden", zoomed && "cursor-grab active:cursor-grabbing")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClick={(event) => {
            if (!dragged.current) return;
            dragged.current = false;
            event.stopPropagation();
          }}
        >
          <div
            className="size-full origin-top-left will-change-transform"
            style={zoomed ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : undefined}
          >
            <video
              ref={video}
              autoPlay
              muted
              playsInline
              data-stream-video={stream.ownerId}
              data-stream-preview={watched ? undefined : ""}
              className={cn(
                "size-full bg-black object-contain transition-[filter,scale] duration-300 motion-reduce:transition-none",
                !watched && "scale-110 blur-lg brightness-50",
              )}
            />
          </div>
        </div>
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
          className="absolute inset-0 m-auto h-9 w-fit rounded-md bg-black/55 px-4 text-white backdrop-blur-sm hover:bg-black/70"
          onClick={(event) => {
            event.stopPropagation();
            onFocus(`${STREAM_KEY}${stream.ownerId}`);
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
        {zoomed && (
          <Tip label="Reset zoom">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-stream-zoom={Math.round(view.scale * 100)}
              className={cn(barButton, "h-8 px-2 tabular-nums")}
              onClick={(event) => {
                event.stopPropagation();
                setZoom(NO_ZOOM);
              }}
            >
              {Math.round(view.scale * 100)}%
            </Button>
          </Tip>
        )}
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
    </>
  );
});

const LONG_PRESS_MS = 500;

function useFullscreenTile(tile: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const update = () => setActive(Boolean(tile.current) && document.fullscreenElement === tile.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [tile]);
  return active;
}

function TileFrame({
  tile,
  focused,
  style,
  menuOpen,
  renderMenu,
  onMenuChange,
  onToggle,
  children,
}: {
  tile: Tile;
  focused: boolean;
  style: CSSProperties;
  menuOpen: boolean;
  renderMenu: (tile: Tile, close: () => void) => ReactNode;
  onMenuChange: (key: string, open: boolean) => void;
  onToggle: (key: string) => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreenTile(frame);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const hasMenu = tile.kind !== "ringing";
  const label =
    tile.kind === "stream"
      ? `${tile.owner?.name ?? "Someone"}'s stream`
      : tile.kind === "person"
        ? tile.person.local ? "You" : tile.person.name
        : tile.user.displayName || tile.user.handle;
  const setOpen = useCallback((open: boolean) => onMenuChange(tile.key, open), [onMenuChange, tile.key]);
  const openMenu = useCallback(() => setOpen(true), [setOpen]);
  const cancelPress = () => {
    if (!press.current) return;
    window.clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancelPress, []);
  return (
    <TileMenuContext.Provider value={openMenu}>
      <div
        ref={frame}
        role="button"
        tabIndex={0}
        aria-label={focused ? `Show everyone, ${label} is focused` : `Focus ${label}`}
        aria-pressed={focused}
        data-call-tile={tile.key}
        style={style}
        className={cn(
          "group/tile relative grid shrink-0 cursor-pointer place-items-center overflow-hidden rounded-md outline-none [container-type:size] focus-visible:ring-2 focus-visible:ring-ring [&:fullscreen]:overflow-visible [&:fullscreen]:rounded-none",
          tile.kind === "stream" ? "bg-black" : "bg-muted",
        )}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (!document.fullscreenElement) onToggle(tile.key);
        }}
        onContextMenu={(event) => {
          if (!hasMenu) return;
          event.preventDefault();
          openMenu();
        }}
        onPointerDown={(event) => {
          if (!event.isPrimary) cancelPress();
          if (!hasMenu || event.pointerType === "mouse" || !event.isPrimary) return;
          cancelPress();
          press.current = {
            x: event.clientX,
            y: event.clientY,
            timer: window.setTimeout(() => {
              press.current = null;
              suppressClick.current = true;
              openMenu();
            }, LONG_PRESS_MS),
          };
        }}
        onPointerMove={(event) => {
          if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress();
        }}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          onToggle(tile.key);
        }}
      >
        {children}
        {hasMenu && (
          <Popover open={menuOpen} onOpenChange={setOpen}>
            <div
              className={cn(
                "absolute top-2 right-2 transition-opacity pointer-coarse:opacity-100",
                menuOpen || fullscreen ? "opacity-100" : "opacity-0 group-hover/tile:opacity-100 group-focus-within/tile:opacity-100",
              )}
            >
              <Tip label="More">
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`More options for ${label}`}
                      data-tile-menu={tile.key}
                      className={barButton}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <MoreHorizontal />
                    </Button>
                  }
                />
              </Tip>
            </div>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={6}
              container={fullscreen ? frame : undefined}
              className="w-72 gap-3 p-3"
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
            >
              {menuOpen && renderMenu(tile, () => setOpen(false))}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </TileMenuContext.Provider>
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
  const focusedNow = useRef(focused);
  useEffect(() => {
    focusedNow.current = focused;
  }, [focused]);
  const focusOn = useCallback((key: string) => {
    if (key.startsWith(STREAM_KEY)) toggleWatch(key.slice(STREAM_KEY.length), true);
    setFocused(key);
  }, []);
  const toggle = useCallback(
    (key: string) => {
      if (focusedNow.current === key) setFocused(null);
      else focusOn(key);
    },
    [focusOn],
  );
  const [menu, setMenu] = useState<string | null>(null);
  const changeMenu = useCallback((key: string, open: boolean) => setMenu((current) => (open ? key : current === key ? null : current)), []);
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const noteAspect = useCallback((ownerId: string, aspect: number) => {
    setAspects((current) => (Math.abs((current[ownerId] ?? 0) - aspect) < 0.01 ? current : { ...current, [ownerId]: aspect }));
  }, []);
  const people = useMemo(() => new Map(chat.people.map((person) => [person.id, person])), [chat.people]);
  const viewersOf = useMemo(() => {
    const viewers = new Map<string, VoiceChatPerson[]>();
    for (const stream of chat.streams)
      viewers.set(stream.ownerId, chat.people.filter((person) => !person.local && person.watching.includes(stream.ownerId)));
    return viewers;
  }, [chat.people, chat.streams]);
  const tiles: Tile[] = [
    ...chat.streams.map((stream): Tile => ({
      key: `${STREAM_KEY}${stream.ownerId}`,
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
    if (tile.kind === "person") return <PersonTile person={tile.person} />;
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
        onAspect={noteAspect}
      />
    );
  };

  const renderMenu = (tile: Tile, close: () => void) => {
    if (tile.kind === "person") return <PersonPanel person={tile.person} chat={chat} host={host} />;
    if (tile.kind !== "stream") return null;
    return (
      <StreamMenu
        ownerId={tile.stream.ownerId}
        name={tile.owner?.name ?? "Someone"}
        local={tile.stream.local}
        watching={tile.watching}
        onClose={close}
      />
    );
  };

  const frame = (tile: Tile, style: CSSProperties) => (
    <TileFrame
      key={tile.key}
      tile={tile}
      focused={focus === tile.key}
      style={style}
      menuOpen={menu === tile.key}
      renderMenu={renderMenu}
      onMenuChange={changeMenu}
      onToggle={toggle}
    >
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
      const mainAspect = main.kind === "stream" ? (aspects[main.stream.ownerId] ?? ASPECT) : ASPECT;
      const mainSize = fitAspect(mainAspect, width, mainHeight);
      body = (
        <div className="flex size-full flex-col items-center" style={{ gap: GAP }}>
          {frame(main, mainSize)}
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
