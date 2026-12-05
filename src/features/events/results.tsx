import { useEffect, useState } from "react";
import { EntryCard } from "./entry-card";
import { eventErrorMessage, eventsApi, type EventDetail, type EventResult } from "./events-api";

export function Results({ detail }: { detail: EventDetail }) {
  const slug = detail.event.slug;
  const [results, setResults] = useState<EventResult[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    eventsApi.results(slug, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setResults(result.results);
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) setError(eventErrorMessage(reason));
      },
    );
    return () => controller.abort();
  }, [slug]);

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!results) return <p className="text-sm text-muted-foreground" role="status">Loading results...</p>;
  return (
    <ol aria-label="Results" className="grid items-start gap-5 sm:grid-cols-2">
      {results.map((result) => (
        <li key={result.id} className={result.place === 1 ? "sm:col-span-2" : undefined}>
          <EntryCard slug={slug} fields={detail.event.fields} item={result} place={result.place} note={result.note} />
        </li>
      ))}
    </ol>
  );
}
