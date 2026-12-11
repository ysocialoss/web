import { StatusIndicator, statusLabels } from "@/components/status-indicator";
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
      className={cn("absolute -right-[6%] -bottom-[6%] z-10 grid size-[44%] min-h-2.5 min-w-2.5 place-items-center rounded-full bg-background p-[5.5%]", className)}
    >
      <StatusIndicator status={status} className="size-full" />
    </span>
  );
}
