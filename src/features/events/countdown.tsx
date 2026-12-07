import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { remaining } from "./event-time";

function Digit({ value, reduced }: { value: string; reduced: boolean }) {
  return (
    <span className="relative inline-flex w-[0.62em] justify-center overflow-visible">
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={value}
          initial={reduced ? false : { opacity: 0, filter: "blur(10px)", y: "-0.35em", scale: 0.9 }}
          animate={{ opacity: 1, filter: "blur(0px)", y: "0em", scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, filter: "blur(10px)", y: "0.35em", scale: 0.9 }}
          transition={{ duration: reduced ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="inline-block"
        >
          {value}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

function Tile({ value, unit, emphasis, reduced }: { value: number; unit: string; emphasis: boolean; reduced: boolean }) {
  const text = String(value).padStart(2, "0");
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative flex min-w-0 flex-1 flex-col items-center gap-1.5 overflow-hidden rounded-2xl px-1 pt-5 pb-4 sm:flex-none sm:rounded-3xl sm:min-w-28 sm:px-5 sm:pt-6 sm:pb-4",
        emphasis ? "bg-foreground text-background" : "bg-foreground/[0.07]",
      )}
    >
      <span className="relative flex font-heading text-5xl leading-none font-semibold tabular-nums sm:text-7xl">
        {[...text].map((char, index) => (
          <Digit key={index} value={char} reduced={reduced} />
        ))}
      </span>
      <span className="relative text-sm font-medium opacity-70 sm:text-base">{unit}</span>
    </div>
  );
}

export function Countdown({ target, now, caption }: { target: string; now: number; caption: string }) {
  const reduced = useReducedMotion() ?? false;
  const left = remaining(Date.parse(target), now);
  if (left.done) return null;
  const parts = [
    left.days > 0 ? { value: left.days, unit: left.days === 1 ? "day" : "days" } : null,
    left.days > 0 || left.hours > 0 ? { value: left.hours, unit: left.hours === 1 ? "hour" : "hours" } : null,
    { value: left.minutes, unit: left.minutes === 1 ? "minute" : "minutes" },
    { value: left.seconds, unit: left.seconds === 1 ? "second" : "seconds" },
  ].filter((part) => part !== null);
  const spoken = parts.map((part) => `${part.value} ${part.unit}`).join(", ");
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div role="timer" aria-label={`${caption}: ${spoken}`} className="flex w-full items-stretch justify-center gap-2.5 sm:gap-4">
        {parts.map((part, index) => (
          <Tile key={part.unit.replace(/s$/, "")} value={part.value} unit={part.unit} emphasis={index === 0} reduced={reduced} />
        ))}
      </div>
      <p className="text-base font-medium text-foreground/80 sm:text-lg">{caption}</p>
    </div>
  );
}
