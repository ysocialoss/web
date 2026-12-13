import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Trophy } from "lucide-react";
import { eventAssetUrl, eventsApi, type EventSummary } from "./events-api";
import { useClock } from "./event-time";
import { ongoingEvents, phaseEndLabel } from "./ongoing";

const staleAfter = 5 * 60_000;
let cached: { at: number; now: string; events: EventSummary[] } | undefined;

function useOngoingEvents() {
  const [list, setList] = useState(cached);
  useEffect(() => {
    if (cached && Date.now() - cached.at < staleAfter) return;
    const controller = new AbortController();
    eventsApi.list(controller.signal)
      .then(({ now, events }) => setList(cached = { at: Date.now(), now, events }))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return list;
}

function OngoingEvent({ event, now }: { event: EventSummary; now: number }) {
  const cover = event.coverSquare ?? event.cover;
  const end = event.stage?.endsAt ?? event.endsAt;
  return (
    <li>
      <Link
        to={`/events/${event.slug}`}
        className="flex items-center gap-3 rounded-2xl bg-foreground/[0.05] p-2 pr-3 outline-none transition-colors hover:bg-foreground/[0.08] focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-foreground/[0.06]">
          {cover
            ? <img src={eventAssetUrl(event.slug, cover.id)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
            : <Trophy aria-hidden="true" className="size-6 text-muted-foreground" />}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 font-heading text-base leading-tight font-semibold">{event.title}</span>
          {end
            ? <time dateTime={end} title={new Date(end).toLocaleString()} className="mt-0.5 block truncate text-sm text-muted-foreground">{phaseEndLabel(event, now)}</time>
            : <span className="mt-0.5 block truncate text-sm text-muted-foreground">{phaseEndLabel(event, now)}</span>}
        </span>
      </Link>
    </li>
  );
}

function OngoingList({ list }: { list: NonNullable<typeof cached> }) {
  const now = useClock(list.now, 60_000);
  const events = ongoingEvents(list.events, now);
  if (!events.length) return null;
  return (
    <section aria-labelledby="ongoing-events-heading">
      <h2 id="ongoing-events-heading" className="text-base font-semibold">
        <Link to="/events" className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">Happening now</Link>
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {events.map((event) => <OngoingEvent key={event.slug} event={event} now={now} />)}
      </ul>
    </section>
  );
}

export function OngoingEvents() {
  const list = useOngoingEvents();
  return list ? <OngoingList list={list} /> : null;
}
