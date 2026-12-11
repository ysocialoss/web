import { StatusIndicator, statusLabels } from "@/components/status-indicator";
import { useUserStatus, type StatusScope } from "@/lib/user-status";
import { cn } from "@/lib/utils";

export function UserStatusBadge({ userId, scope, className }: { userId: string; scope?: StatusScope; className?: string }) {
  const status = useUserStatus(userId, scope);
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
