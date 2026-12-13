import type { EventSummary, StageKind } from "./events-api";

export const ongoingLimit = 3;

const stageEnds: Record<StageKind, string> = {
  info: "Next stage starts",
  submission: "Submissions close",
  review: "Review ends",
  voting: "Voting closes",
  results: "Results close",
};

const endOf = (event: EventSummary) => {
  const end = event.stage?.endsAt ?? event.endsAt;
  return end ? Date.parse(end) : Infinity;
};

export function ongoingEvents(events: EventSummary[], now: number) {
  return events
    .filter((event) => (event.phase === "live" || event.phase === "judging") && endOf(event) > now)
    .sort((a, b) => endOf(a) - endOf(b))
    .slice(0, ongoingLimit);
}

export function phaseEndLabel(event: EventSummary, now: number, locale?: string) {
  const end = endOf(event);
  if (!Number.isFinite(end)) return event.stage?.title ?? "Happening now";
  const minutes = Math.max(1, Math.round((end - now) / 60_000));
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
  const relative = minutes < 60
    ? format.format(minutes, "minute")
    : minutes < 48 * 60
      ? format.format(Math.round(minutes / 60), "hour")
      : format.format(Math.round(minutes / 1440), "day");
  return `${event.stage ? stageEnds[event.stage.kind] : "Ends"} ${relative}`;
}
