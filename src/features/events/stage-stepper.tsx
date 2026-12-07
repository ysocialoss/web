import { cn } from "@/lib/utils";
import type { EventDetail } from "./events-api";
import { formatDateTimeRange } from "./event-time";
import { stageSummary } from "./stage-copy";

export function StageStepper({ detail, now }: { detail: EventDetail; now: number }) {
  const { stages } = detail;
  const currentIndex = stages.findIndex((stage) => stage.id === detail.currentStageId);
  const current = currentIndex >= 0 ? stages[currentIndex] : null;
  const next = stages.find((stage) => stage.id === detail.nextStageId) ?? null;
  const reached = (index: number) =>
    currentIndex === -1 ? Date.parse(stages[index].endsAt) <= now : index <= currentIndex;
  const description = current
    ? current.blurb || stageSummary[current.kind]
    : next
      ? `Next up: ${next.title}.`
      : detail.phase === "ended"
        ? "This event has ended."
        : "";

  return (
    <section aria-label="Schedule" className="flex w-full flex-col items-center gap-5 pt-8">
      <ol aria-label="Stages" className="grid w-full gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((stage, index) => {
          const isCurrent = index === currentIndex;
          return (
            <li key={stage.id} aria-current={isCurrent ? "step" : undefined} className="flex min-w-0 flex-col items-center gap-2.5">
              <span
                aria-hidden="true"
                className={cn(
                  "h-2.5 w-full rounded-full transition-colors duration-500",
                  reached(index) ? "bg-[oklch(0.78_0.214_149.42)]" : "bg-foreground/15",
                )}
              />
              <span
                className={cn(
                  "hidden w-full truncate text-center text-base sm:block",
                  isCurrent ? "font-semibold text-foreground" : reached(index) ? "text-foreground/80" : "text-foreground/50",
                )}
              >
                {stage.title}
              </span>
              <span className="sr-only">{reached(index) && !isCurrent ? "done" : isCurrent ? "current" : "upcoming"}</span>
            </li>
          );
        })}
      </ol>

      {(description || current) && (
        <div className="flex max-w-xl flex-col gap-1.5">
          {description && <p className="text-lg text-balance text-foreground/85">{description}</p>}
          {current && (
            <p className="text-base text-foreground/60">
              {formatDateTimeRange(current.startsAt, current.endsAt)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
