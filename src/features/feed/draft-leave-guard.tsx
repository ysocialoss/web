import { useEffect } from "react";
import { useBlocker } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function DraftLeaveGuard({
  dirty,
  canSave,
  unsavable = "Voice messages can't be saved in drafts.",
  saving,
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  canSave: boolean;
  /** Why this post can't become a draft, shown when `canSave` is false. */
  unsavable?: string;
  saving: boolean;
  onSave: () => Promise<boolean>;
  onDiscard: () => Promise<void> | void;
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const blocked = blocker.state === "blocked";
  return (
    <Dialog
      open={blocked}
      onOpenChange={(open) => {
        if (!open && blocked && !saving) blocker.reset();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Leave without posting?</DialogTitle>
          <DialogDescription>
            {canSave
              ? "You have a post in progress. Save it as a draft to pick it up later."
              : `You have a post in progress. ${unsavable}`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            disabled={saving}
            onClick={() => blocked && blocker.reset()}
          >
            Continue writing
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!canSave || saving}
            onClick={async () => {
              if (blocked && (await onSave())) blocker.proceed();
            }}
          >
            Save as draft
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={saving}
            onClick={async () => {
              await onDiscard();
              if (blocked) blocker.proceed();
            }}
          >
            Discard post
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
