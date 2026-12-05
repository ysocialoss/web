import { useEffect, useState } from "react";
import { Link } from "react-router";
import { eventAssetUrl, eventsApi, type EventDetail } from "./events-api";
import { EventSticker, type ArtKind } from "./event-art";
import { remaining } from "./event-time";
import { cn } from "@/lib/utils";

const cache = new Map<string, Promise<EventDetail>>();

function load(slug: string) {
  let pending = cache.get(slug);
  if (!pending) {
    pending = eventsApi.detail(slug, new AbortController().signal);
    cache.set(slug, pending);
    pending.catch(() => cache.delete(slug));
    window.setTimeout(() => cache.delete(slug), 60_000);
  }
  return pending;
}

const art: Record<EventDetail["phase"], ArtKind> = {
  live: "trophy",
  upcoming: "gift",
  judging: "star",
  ended: "heart",
};

function timeLeft(target: string) {
  const left = remaining(Date.parse(target), Date.now());
  if (left.days > 0) return `${left.days}d ${left.hours}h`;
  if (left.hours > 0) return `${left.hours}h ${left.minutes}m`;
  return `${left.minutes}m`;
}

function status(detail: EventDetail) {
  const stage = detail.stages.find((item) => item.id === detail.currentStageId);
  if (detail.phase === "live" && stage) return `${stage.title} ends in ${timeLeft(stage.endsAt)}`;
  if (detail.phase === "upcoming") {
    const first = detail.stages[0];
    return first ? `Starts in ${timeLeft(first.startsAt)}` : "Coming up";
  }
  return detail.phase === "judging" ? "Entries are being judged" : "This event has ended";
}

export function EventEmbed({ slug, href }: { slug: string; href: string }) {
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    load(slug).then(
      (value) => active && setDetail(value),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [slug]);
  if (failed) return null;
  const url = new URL(href);
  const className =
    "group relative mt-3 flex min-h-32 max-w-[28rem] items-center gap-4 overflow-hidden rounded-3xl bg-foreground/[0.06] p-4 transition-colors hover:bg-foreground/[0.1] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
  const cover = detail?.event.coverSquare ?? detail?.event.cover ?? null;
  const body = detail ? (
    <>
      {cover ? (
        <img
          src={eventAssetUrl(detail.event.slug, cover.id)}
          alt=""
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute inset-y-0 left-0 h-full aspect-square object-cover"
          style={{ maskImage: "linear-gradient(to right, #000 35%, transparent)", WebkitMaskImage: "linear-gradient(to right, #000 35%, transparent)" }}
        />
      ) : (
        <span className="size-16 shrink-0 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none">
          <EventSticker kind={art[detail.phase]} />
        </span>
      )}
      <span className={cn("relative flex min-w-0 flex-1 flex-col gap-0.5", cover && "pl-24")}>
        <span className="font-heading text-xl leading-tight font-bold wrap-anywhere">{detail.event.title}</span>
        {detail.event.tagline && <span className="line-clamp-2 text-sm text-foreground/75">{detail.event.tagline}</span>}
        <span className="text-sm font-medium text-foreground/85">{status(detail)}</span>
      </span>
    </>
  ) : (
    <span role="status" className="flex w-full animate-pulse items-center gap-4 motion-reduce:animate-none">
      <span className="sr-only">Loading event</span>
      <span aria-hidden="true" className="size-16 shrink-0 rounded-2xl bg-foreground/10" />
      <span aria-hidden="true" className="flex-1 space-y-2">
        <span className="block h-3 w-1/3 rounded bg-foreground/10" />
        <span className="block h-4 w-3/4 rounded bg-foreground/10" />
        <span className="block h-3 w-1/2 rounded bg-foreground/10" />
      </span>
    </span>
  );
  return url.origin === window.location.origin ? (
    <Link to={`${url.pathname}${url.search}`} className={className}>
      {body}
    </Link>
  ) : (
    <a href={href} className={className}>
      {body}
    </a>
  );
}
