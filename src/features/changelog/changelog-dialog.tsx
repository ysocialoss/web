import { useEffect, useState } from "react";
import { z } from "zod/mini";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, sendRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import { closeChangelog, useChangelogState } from "./changelog-store";

const categories = ["new", "improved", "fixed", "removed", "technical"] as const;
type Category = (typeof categories)[number];
const categoryStyles: Record<Category, { label: string; pill: string; rule: string }> = {
  new: {
    label: "New",
    pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    rule: "border-emerald-500/50",
  },
  improved: {
    label: "Improved",
    pill: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
    rule: "border-sky-500/50",
  },
  fixed: {
    label: "Fixed",
    pill: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    rule: "border-amber-500/50",
  },
  removed: {
    label: "Removed",
    pill: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
    rule: "border-rose-500/50",
  },
  technical: {
    label: "Technical",
    pill: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
    rule: "border-violet-500/50",
  },
};

const entrySchema = z.object({
  id: z.string(),
  category: z.enum(categories),
  title: z.string(),
  body: z.string(),
});
const releaseSchema = z.object({
  id: z.string(),
  tag: z.string(),
  createdAt: z.string(),
  entries: z.array(entrySchema),
});
const pageSchema = z.object({
  upcoming: z.array(entrySchema),
  releases: z.array(releaseSchema),
  nextCursor: z.nullable(z.string()),
});
type Entry = z.infer<typeof entrySchema>;
type Release = z.infer<typeof releaseSchema>;

const loadPage = (before?: string, signal?: AbortSignal) =>
  sendRequest(
    "/api/changelog" + (before ? "?before=" + encodeURIComponent(before) : ""),
    pageSchema,
    "GET",
    undefined,
    signal,
  );

const releaseDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export function ChangelogDialog() {
  const { open } = useChangelogState();
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) closeChangelog(); }}>
      <DialogContent className="flex max-h-[88dvh] flex-col overflow-hidden sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-semibold">
            What's new
          </DialogTitle>
          <DialogDescription className="text-base">The latest changes to ysocial.</DialogDescription>
        </DialogHeader>
        {open && <ChangelogContent />}
      </DialogContent>
    </Dialog>
  );
}

function ChangelogContent() {
  const [upcoming, setUpcoming] = useState<Entry[]>([]);
  const [releases, setReleases] = useState<Release[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    loadPage(undefined, controller.signal)
      .then((page) => {
        setUpcoming(page.upcoming);
        setReleases(page.releases);
        setCursor(page.nextCursor);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, []);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await loadPage(cursor);
      setReleases((current) => [...(current ?? []), ...page.releases]);
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1 pb-1">
      {upcoming.length > 0 && (
        <ReleaseGroup label="Coming soon" note="On staging, not live yet" entries={upcoming} />
      )}
      {releases?.map((release, index) => (
        <ReleaseGroup
          key={release.id}
          label={index === 0 && upcoming.length === 0 ? "Latest" : undefined}
          date={release.createdAt}
          entries={release.entries}
        />
      ))}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!releases && !error && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-32" />
          {[0, 1, 2].map((key) => <Skeleton key={key} className="h-12 w-full" />)}
        </div>
      )}
      {releases?.length === 0 && upcoming.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">No updates yet. Check back soon.</p>
      )}
      {cursor && (
        <Button variant="ghost" className="self-center" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? "Loading…" : "Show older updates"}
        </Button>
      )}
    </div>
  );
}

function ReleaseGroup({ label, note, date, entries }: { label?: string; note?: string; date?: string; entries: Entry[] }) {
  const groups = categories
    .map((category) => ({ category, items: entries.filter((entry) => entry.category === category) }))
    .filter((group) => group.items.length > 0);
  return (
    <section className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6">
      {(label || note || date) && (
        <div className="-mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-base font-medium">
            {label}
            {note && <span className="ml-2 text-sm font-normal text-muted-foreground">{note}</span>}
          </p>
          {date && (
            <time dateTime={date} className="text-sm text-muted-foreground">
              {releaseDate(date)}
            </time>
          )}
        </div>
      )}
      {groups.map(({ category, items }) => {
        const style = categoryStyles[category];
        return (
          <div key={category} className="flex flex-col gap-3">
            <h4>
              <span className={cn("inline-flex rounded-full px-3 py-1 text-sm font-semibold", style.pill)}>
                {style.label}
              </span>
            </h4>
            <ul className={cn("flex flex-col gap-4 border-l-2 pl-4", style.rule)}>
              {items.map((entry) => (
                <li key={entry.id} className="flex flex-col gap-1">
                  <span className="text-base leading-snug font-medium">{entry.title}</span>
                  {entry.body && (
                    <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap text-foreground/80">{entry.body}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
