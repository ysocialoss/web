import { StatusIndicator, statusLabels } from "@/components/status-indicator";
import { useShownStatus } from "@/lib/presence";
import { useUserStatus } from "@/lib/user-status";
import { cn } from "@/lib/utils";

export function UserStatusBadge({ userId, className }: { userId: string; className?: string }) {
  const status = useUserStatus(userId);
  if (!status) return null;
  return (
    <span
      role="img"
      aria-label={statusLabels[status]}
      data-user-status={status}
      className={cn("absolute -right-[6%] -bottom-[6%] z-10 grid size-[37%] min-h-2 min-w-2 place-items-center rounded-full bg-background p-[5.5%]", className)}
    >
      <StatusIndicator status={status} className="size-full" />
    </span>
  );
}

export function OwnStatusBadge({ className }: { className?: string }) {
  const status = useShownStatus();
  return (
    <span
      role="img"
      aria-label={statusLabels[status]}
      data-own-status={status}
      className={cn("pointer-events-none absolute -right-[6%] -bottom-[6%] z-10 grid size-[37%] min-h-2.5 min-w-2.5 place-items-center rounded-full bg-background p-[5.5%]", className)}
    >
      <StatusIndicator status={status} className="size-full" />
    </span>
  );
}
