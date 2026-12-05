import { useState } from "react";
import { Pencil, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntryContent } from "./entry-card";
import { eventErrorMessage, eventsApi, type EventField, type OwnSubmission, type SubmissionStatus } from "./events-api";

const statusLabels: Record<SubmissionStatus, string> = {
  pending: "In review",
  approved: "Approved",
  rejected: "Not accepted",
  withdrawn: "Withdrawn",
};

export function OwnEntries({
  slug,
  fields,
  submissions,
  canEdit,
  canWithdraw,
  onEdit,
  onChanged,
}: {
  slug: string;
  fields: EventField[];
  submissions: OwnSubmission[];
  canEdit: boolean;
  canWithdraw: boolean;
  onEdit: (id: string) => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const active = submissions.filter((entry) => entry.status !== "withdrawn");
  if (!active.length) return null;

  async function withdraw(entry: OwnSubmission) {
    setBusy(entry.id);
    setError("");
    try {
      await eventsApi.withdraw(slug, entry.id);
      onChanged();
    } catch (reason) {
      setError(eventErrorMessage(reason));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="own-entries" className="flex flex-col gap-4">
      <h2 id="own-entries" className="font-heading text-2xl font-semibold">
        {active.length === 1 ? "Your entry" : "Your entries"}
      </h2>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        {active.map((entry) => (
          <article key={entry.id} className="flex flex-col overflow-hidden rounded-3xl bg-foreground/[0.05]">
            <EntryContent slug={slug} fields={fields} data={entry.data} images={entry.images}>
              <div className="flex items-center justify-between gap-2">
                <Badge variant={entry.status === "rejected" ? "destructive" : entry.status === "approved" ? "default" : "secondary"}>
                  {statusLabels[entry.status]}
                </Badge>
                {(canEdit || canWithdraw) && (
                  <div className="flex gap-1">
                    {canEdit && (
                      <Button type="button" variant="outline" size="sm" onClick={() => onEdit(entry.id)}>
                        <Pencil aria-hidden="true" /> Edit
                      </Button>
                    )}
                    {canWithdraw && (
                      <Button type="button" variant="ghost" size="sm" disabled={busy === entry.id} onClick={() => void withdraw(entry)}>
                        <Undo2 aria-hidden="true" /> Withdraw
                      </Button>
                    )}
                  </div>
                )}
              </div>
              {entry.status === "rejected" && entry.feedback && (
                <p role="note" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  {entry.feedback}
                </p>
              )}
            </EntryContent>
          </article>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
