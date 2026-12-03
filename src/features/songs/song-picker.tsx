import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Disc3, LoaderCircle, Search, X } from "lucide-react";
import { api, errorMessage, songCoverUrl, type Song, type SongSearchItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Page = {
  query: string;
  items: SongSearchItem[];
  next: number | null;
  error: string;
  more: boolean;
};

function Row({ item, busy, disabled, onPick }: { item: SongSearchItem; busy: boolean; disabled: boolean; onPick: () => void }) {
  const cover = songCoverUrl(item.coverMd5, 56);
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onPick}
        data-song-id={item.id}
        className="flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
          {cover ? (
            <img src={cover} srcSet={`${cover} 1x, ${songCoverUrl(item.coverMd5, 120)} 2x`} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />
          ) : (
            <Disc3 aria-hidden="true" className="size-5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item.title}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <span className="truncate">{item.artist}</span>
            {item.explicit && (
              <span aria-label="Explicit" className="grid size-4 shrink-0 place-items-center rounded-[3px] bg-muted-foreground/25 text-[10px] leading-none font-bold">
                E
              </span>
            )}
          </span>
        </span>
        {busy && <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-muted-foreground" />}
      </button>
    </li>
  );
}

export function SongPicker({ onSelect }: { onSelect: (song: Song) => void }) {
  const searchId = useId();
  const scrollRoot = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLLIElement>(null);
  const moreRequest = useRef<AbortController | null>(null);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState<Page | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [chooseError, setChooseError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(input.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [input]);

  const current = page?.query === query ? page : null;

  useEffect(() => {
    const controller = new AbortController();
    scrollRoot.current?.scrollTo({ top: 0 });
    api
      .searchSongs(query, 0, controller.signal)
      .then((first) => {
        if (!controller.signal.aborted) setPage({ query, items: first.items, next: first.nextIndex, error: "", more: false });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setPage({ query, items: [], next: null, error: errorMessage(error), more: false });
      });
    return () => {
      controller.abort();
      moreRequest.current?.abort();
    };
  }, [query, attempt]);

  const loadMore = useCallback(
    (from: number) => {
      const controller = new AbortController();
      moreRequest.current = controller;
      const here = (previous: Page | null) => (previous?.query === query ? previous : null);
      setPage((previous) => {
        const found = here(previous);
        return found ? { ...found, more: true, error: "" } : previous;
      });
      api
        .searchSongs(query, from, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) return;
          setPage((previous) => {
            const found = here(previous);
            if (!found) return previous;
            const seen = new Set(found.items.map((item) => item.id));
            return {
              ...found,
              items: [...found.items, ...next.items.filter((item) => !seen.has(item.id))],
              next: next.nextIndex,
              more: false,
            };
          });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            setPage((previous) => {
              const found = here(previous);
              return found ? { ...found, more: false, error: errorMessage(error) } : previous;
            });
        });
    },
    [query],
  );

  const next = current && !current.more && !current.error ? current.next : null;
  useEffect(() => {
    const root = scrollRoot.current;
    const target = bottom.current;
    if (!root || !target || next === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          loadMore(next);
        }
      },
      { root, rootMargin: "0px 0px 240px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [next, loadMore]);

  async function choose(item: SongSearchItem) {
    if (choosing !== null) return;
    setChoosing(item.id);
    setChooseError("");
    try {
      onSelect((await api.selectSong(item.id, AbortSignal.timeout(15_000))).song);
    } catch (error) {
      setChooseError(errorMessage(error));
      setChoosing(null);
    }
  }

  const items = current?.items ?? [];
  const firstLoad = current === null;
  return (
    <DialogContent showCloseButton={false} className="gap-3 sm:max-w-lg">
      <DialogTitle className="sr-only">Add a song</DialogTitle>
      <DialogDescription className="sr-only">Search for a song to attach to your post.</DialogDescription>
      <div className="flex items-center gap-2 rounded-lg border border-input px-3 focus-within:ring-2 focus-within:ring-ring">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <label className="sr-only" htmlFor={searchId}>
          Search songs
        </label>
        <input
          id={searchId}
          type="search"
          autoFocus
          autoComplete="off"
          value={input}
          maxLength={100}
          placeholder="Search songs or artists"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              setQuery(input.trim());
            }
          }}
          className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        <DialogClose
          render={<Button type="button" variant="ghost" size="icon-sm" className="-mr-2 shrink-0" aria-label="Close" />}
        >
          <X aria-hidden="true" />
        </DialogClose>
      </div>
      <div
        ref={scrollRoot}
        role="region"
        aria-label="Song results"
        aria-busy={firstLoad || Boolean(current?.more)}
        tabIndex={0}
        className="h-[min(50dvh,24rem)] overflow-y-auto overscroll-contain"
      >
        {firstLoad && (
          <p role="status" className="p-3 text-muted-foreground">
            Loading songs…
          </p>
        )}
        {items.length > 0 && (
          <ul className="space-y-0.5">
            {items.map((item) => (
              <Row key={item.id} item={item} busy={choosing === item.id} disabled={choosing !== null} onPick={() => void choose(item)} />
            ))}
            {next !== null && <li ref={bottom} aria-hidden="true" className="h-px" />}
          </ul>
        )}
        {current?.more && (
          <p role="status" className="flex justify-center p-3 text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            <span className="sr-only">Loading more songs…</span>
          </p>
        )}
        {current && !current.error && items.length === 0 && (
          <p role="status" className="p-3 text-muted-foreground">
            No songs found.
          </p>
        )}
        {current?.error && (
          <div className="space-y-2 p-3">
            <p role="alert" className="text-destructive">
              {current.error}
            </p>
            <Button type="button" variant="outline" onClick={() => (items.length && current.next !== null ? loadMore(current.next) : setAttempt((count) => count + 1))}>
              Retry
            </Button>
          </div>
        )}
      </div>
      {chooseError && (
        <p role="alert" className="text-sm text-destructive">
          {chooseError}
        </p>
      )}
      <p className="text-xs text-muted-foreground">Song info and 30 second previews from Deezer.</p>
    </DialogContent>
  );
}
