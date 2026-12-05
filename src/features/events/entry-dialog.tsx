import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { EventField, OwnSubmission } from "./events-api";
import { SubmissionForm } from "./submission-form";

export function EntryDialog({
  slug,
  eventTitle,
  fields,
  submission,
  onClose,
  onSaved,
}: {
  slug: string;
  eventTitle: string;
  fields: EventField[];
  submission: OwnSubmission | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-6 overflow-y-auto p-6 sm:max-w-3xl sm:p-8">
        <DialogHeader className="gap-1.5 pr-8">
          <DialogTitle className="font-heading text-2xl font-semibold sm:text-3xl">
            {submission ? "Edit your entry" : "Send in your entry"}
          </DialogTitle>
          <DialogDescription className="text-base">
            {eventTitle}. Your progress is kept on this device until you send it, even if you close this window or reload the page.
          </DialogDescription>
        </DialogHeader>
        <SubmissionForm slug={slug} fields={fields} submission={submission} onSaved={onSaved} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}
