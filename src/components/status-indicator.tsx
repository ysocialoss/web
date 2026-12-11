import { useId } from "react";
import type { PresenceStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

export const statusLabels: Record<PresenceStatus, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  offline: "Offline",
};

export function StatusIndicator({ status, className }: { status: PresenceStatus; className?: string }) {
  const maskId = useId();
  const mask = `url(#${maskId})`;
  const color =
    status === "online"
      ? "text-green-500"
      : status === "idle"
        ? "text-orange-400"
        : status === "dnd"
          ? "text-red-600"
          : "text-zinc-400 dark:text-zinc-500";
  return (
    <svg aria-hidden="true" viewBox="0 0 10 10" className={cn("size-3.5 shrink-0", color, className)}>
      {status === "idle" ? (
        <>
          <mask id={maskId}>
            <rect width="10" height="10" fill="white" />
            <circle cx="7.6" cy="2.6" r="3.5" fill="black" />
          </mask>
          <circle cx="5" cy="5" r="5" fill="currentColor" mask={mask} />
        </>
      ) : status === "dnd" ? (
        <>
          <mask id={maskId}>
            <rect width="10" height="10" fill="white" />
            <rect x="1.9" y="3.9" width="6.2" height="2.2" rx="1.1" fill="black" />
          </mask>
          <circle cx="5" cy="5" r="5" fill="currentColor" mask={mask} />
        </>
      ) : status === "offline" ? (
        <circle cx="5" cy="5" r="3.7" fill="none" stroke="currentColor" strokeWidth="2.6" />
      ) : (
        <circle cx="5" cy="5" r="5" fill="currentColor" />
      )}
    </svg>
  );
}
