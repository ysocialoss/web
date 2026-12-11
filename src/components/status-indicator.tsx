import { Minus, Moon } from "lucide-react";
import type { PresenceStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

export const statusLabels: Record<PresenceStatus, string> = {
  online: "Online",
  idle: "Idle",
  dnd: "Do Not Disturb",
  offline: "Offline",
};

export function StatusIndicator({ status, className }: { status: PresenceStatus; className?: string }) {
  const base = "relative inline-grid size-3 shrink-0 place-items-center rounded-full";
  if (status === "idle")
    return (
      <span aria-hidden="true" className={cn(base, "text-orange-500", className)}>
        <Moon className="size-full fill-current" strokeWidth={0} />
      </span>
    );
  if (status === "dnd")
    return (
      <span aria-hidden="true" className={cn(base, "bg-red-500 text-white", className)}>
        <Minus className="size-full" strokeWidth={4} />
      </span>
    );
  if (status === "offline")
    return <span aria-hidden="true" className={cn(base, "border-2 border-zinc-400 dark:border-zinc-500", className)} />;
  return <span aria-hidden="true" className={cn(base, "bg-green-500", className)} />;
}
