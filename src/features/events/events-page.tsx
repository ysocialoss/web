import { useEffect, useState } from "react";
import { Link } from "react-router";
import { BlurhashCanvas } from "@/components/blurhash-image";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/use-page-title";
import { cn } from "@/lib/utils";
import { eventAssetUrl, eventErrorMessage, eventsApi, type EventSummary, type Phase } from "./events-api";
import { EventArt, EventSticker, type ArtKind } from "./event-art";
import { formatDateRange } from "./event-time";

const cardArt: Record<Phase, ArtKind> = { live: "trophy", upcoming: "gift", judging: "star", ended: "heart" };

const groups: { phase: Phase; title: string }[] = [
  { phase: "live", title: "Happening now" },
  { phase: "judging", title: "Being judged" },
  { phase: "upcoming", title: "Coming up" },
  { phase: "ended", title: "Past events" },
];

function EventCard({ event }: { event: EventSummary }) {
  const live = event.phase === "live";
  return (
    <li>
      <Link
        to={`/events/${event.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-3xl bg-foreground/[0.05] transition-all hover:-translate-y-0.5 hover:bg-foreground/[0.08] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        {event.cover ? (
          <div className="relative aspect-[5/2] w-full overflow-hidden bg-foreground/[0.04]">
            {event.cover.blurhash && <BlurhashCanvas blurhash={event.cover.blurhash} className="absolute inset-0" />}
            <img
              src={eventAssetUrl(event.slug, event.cover.id)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="flex h-36 items-center justify-center bg-foreground/[0.04]"
          >
            <span className="size-20 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none"><EventSticker kind={cardArt[event.phase]} /></span>
          </div>
        )}
        <div className="flex flex-1 flex-col gap-2 p-5">
          <div className="flex flex-wrap items-center gap-2">
            {live && <span className="text-sm font-semibold text-[oklch(0.58_0.19_149.42)] dark:text-[oklch(0.78_0.214_149.42)]">Live</span>}
            {event.stage && live && <span className="text-sm font-medium">{event.stage.title}</span>}
          </div>
          <h3 className="font-heading text-2xl leading-tight font-semibold text-balance">{event.title}</h3>
          {event.tagline && <p className="text-base text-foreground/75">{event.tagline}</p>}
          {event.startsAt && event.endsAt && (
            <p className="mt-auto pt-2 text-sm text-foreground/70">
              {formatDateRange(event.startsAt, event.endsAt)}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

export function EventsPage() {
  usePageTitle("Events");
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    eventsApi.list(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setError("");
          setEvents(result.events);
        }
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) setError(eventErrorMessage(reason));
      },
    );
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-12 pb-20">
      <header className="relative flex flex-col items-center gap-3 px-2 pt-24 pb-6 text-center sm:py-20">
        <EventArt />
        <h1 className="relative z-10 font-heading text-6xl font-bold tracking-tight sm:text-8xl">Events</h1>
        <p className="relative z-10 max-w-lg text-xl text-balance text-foreground/75">Contests and community challenges. Join in, vote and win.</p>
      </header>
      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 text-base text-destructive">
          {error}
          <Button type="button" variant="outline" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      )}
      {!events && !error && <p className="text-center text-base text-muted-foreground" role="status">Loading events...</p>}
      {events && events.length === 0 && (
        <p className="rounded-3xl bg-foreground/[0.05] p-10 text-center text-lg text-foreground/75">There are no events yet.</p>
      )}
      {events &&
        groups.map(({ phase, title }) => {
          const list = events.filter((event) => event.phase === phase);
          return list.length ? (
            <section key={phase} aria-labelledby={`events-${phase}`} className="flex flex-col gap-5">
              <h2 id={`events-${phase}`} className="font-heading text-3xl font-semibold">
                {title}
              </h2>
              <ul className={cn("grid gap-5", list.length > 1 && "sm:grid-cols-2")}>
                {list.map((event) => (
                  <EventCard key={event.slug} event={event} />
                ))}
              </ul>
            </section>
          ) : null;
        })}
    </div>
  );
}
