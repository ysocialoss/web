import type { ReactNode } from "react";
import { Countdown } from "./countdown";
import type { EventDetail, EventStage } from "./events-api";
import { stageCaption } from "./stage-copy";

export function EventHero({
  detail,
  now,
  stage,
  next,
  children,
}: {
  detail: EventDetail;
  now: number;
  stage: EventStage | null;
  next: EventStage | null;
  children?: ReactNode;
}) {
  const { event } = detail;
  let countdown: { target: string; caption: string } | null = null;
  if (stage && !detail.overridden) countdown = { target: stage.endsAt, caption: stageCaption[stage.kind] };
  else if (!stage && next) countdown = { target: next.startsAt, caption: `until ${next.title.toLowerCase()} begins` };

  return (
    <header className="relative px-2 pt-10 pb-12 sm:pt-16 sm:pb-14 lg:pt-20">
      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-9 text-center">
        <div className="flex flex-col items-center gap-3">
          <h1 className="font-heading text-5xl leading-[1.05] font-bold tracking-tight text-balance sm:text-7xl">
            {event.title}
          </h1>
          {event.tagline && <p className="max-w-xl text-xl text-balance text-foreground/70">{event.tagline}</p>}
        </div>

        {countdown && <Countdown target={countdown.target} now={now} caption={countdown.caption} />}
        {children}
      </div>
    </header>
  );
}
