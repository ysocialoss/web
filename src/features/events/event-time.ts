import { useEffect, useState } from "react";

const timeParts = { hour: "numeric", minute: "2-digit" } as const;
const dateTime = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...timeParts });
const dateTimeWithYear = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", ...timeParts });
const dateOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dateOnlyWithYear = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });

const crossesYears = (from: string, to: string) => new Date(from).getFullYear() !== new Date(to).getFullYear();

export function formatDateTimeRange(from: string, to: string) {
  const formatter = crossesYears(from, to) ? dateTimeWithYear : dateTime;
  return `${formatter.format(new Date(from))} to ${formatter.format(new Date(to))}`;
}

export function formatDateRange(from: string, to: string) {
  const formatter = crossesYears(from, to) ? dateOnlyWithYear : dateOnly;
  return `${formatter.format(new Date(from))} to ${formatter.format(new Date(to))}`;
}

export function useClock(serverTime: string, intervalMs = 1000) {
  const [offset] = useState(() => Date.parse(serverTime) - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offset), intervalMs);
    return () => window.clearInterval(timer);
  }, [offset, intervalMs]);
  return now;
}

export function remaining(target: number, now: number) {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    done: total === 0,
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
