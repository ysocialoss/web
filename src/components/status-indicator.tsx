import { useId } from "react";
import { Moon } from "lucide-react";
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
  const base = "relative inline-grid size-3.5 shrink-0 place-items-center";
  if (status === "idle")
    return (
      <span aria-hidden="true" className={cn(base, "text-orange-400", className)}>
        <Moon className="size-full fill-current" strokeWidth={0} />
      </span>
    );
  if (status === "dnd")
    return (
      <span aria-hidden="true" className={cn(base, "text-red-600", className)}>
        <svg viewBox="0 0 10 10" className="size-[72%]">
          <mask id={maskId}>
            <rect width="10" height="10" fill="white" />
            <rect x="2.2" y="4.1" width="5.6" height="1.8" rx="0.9" fill="black" />
          </mask>
          <circle cx="5" cy="5" r="5" fill="currentColor" mask={`url(#${maskId})`} />
        </svg>
      </span>
    );
  if (status === "offline")
    return (
      <span aria-hidden="true" className={cn(base, className)}>
        <span className="size-[72%] rounded-full border-[2.5px] border-zinc-400 dark:border-zinc-500" />
      </span>
    );
  return (
    <span aria-hidden="true" className={cn(base, className)}>
      <span className="size-[60%] rounded-full bg-green-500" />
    </span>
  );
}
