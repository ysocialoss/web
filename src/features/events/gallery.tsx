import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EntryCard } from "./entry-card";
import {
  eventErrorMessage,
  eventsApi,
  type EventDetail,
  type GalleryItem,
  type VoteSummary,
} from "./events-api";

type Page = { items: GalleryItem[]; total: number; page: number };

export function Gallery({
  detail,
  canVote,
  onVotes,
}: {
  detail: EventDetail;
  canVote: boolean;
  onVotes: (summary: VoteSummary) => void;
}) {
  const slug = detail.event.slug;
  const [state, setState] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    eventsApi.gallery(slug, 1, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setState({ items: result.submissions, total: result.total, page: 1 });
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) setError(eventErrorMessage(reason));
      },
    );
    return () => controller.abort();
  }, [slug]);

  const more = useCallback(async () => {
    if (!state) return;
    setLoadingMore(true);
    try {
      const result = await eventsApi.gallery(slug, state.page + 1, AbortSignal.timeout(15_000));
      setState((current) =>
        current && {
          items: [...current.items, ...result.submissions.filter((item) => !current.items.some((known) => known.id === item.id))],
          total: result.total,
          page: result.page,
        },
      );
    } catch (reason) {
      setError(eventErrorMessage(reason));
    } finally {
      setLoadingMore(false);
    }
  }, [slug, state]);

  async function toggle(item: GalleryItem) {
    setBusy(item.id);
    setError("");
    try {
      const summary = item.voted ? await eventsApi.unvote(slug, item.id) : await eventsApi.vote(slug, item.id);
      setState((current) =>
        current && {
          ...current,
          items: current.items.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  voted: !item.voted,
                  votes: entry.votes === null ? null : Math.max(0, entry.votes + (item.voted ? -1 : 1)),
                }
              : entry,
          ),
        },
      );
      onVotes(summary);
    } catch (reason) {
      setError(eventErrorMessage(reason));
    } finally {
      setBusy(null);
    }
  }

  if (!state && !error) return <p className="text-sm text-muted-foreground" role="status">Loading entries...</p>;
  const outOfVotes = detail.viewer.votesRemaining === 0;
  return (
    <div className="flex flex-col gap-5">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {state && state.items.length === 0 && <p className="rounded-3xl bg-foreground/[0.05] p-8 text-center text-base text-muted-foreground">No entries yet.</p>}
      <div className="grid items-start gap-5 sm:grid-cols-2">
      {state?.items.map((item) => (
        <EntryCard
          key={item.id}
          slug={slug}
          fields={detail.event.fields}
          item={item}
          voteAction={
            canVote && !item.own
              ? {
                  enabled: item.voted || !outOfVotes,
                  busy: busy === item.id,
                  label: item.voted ? "Voted" : "Vote",
                  onToggle: () => void toggle(item),
                }
              : undefined
          }
        />
      ))}
      </div>
      {state && state.items.length < state.total && (
        <Button type="button" variant="outline" className="self-center" disabled={loadingMore} onClick={() => void more()}>
          {loadingMore ? "Loading..." : "Show more"}
        </Button>
      )}
    </div>
  );
}
