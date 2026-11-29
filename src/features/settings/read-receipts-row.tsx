import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { dmApi, dmError } from "@/features/dms/dm-api";

/** Read receipts are reciprocal: turning them off hides yours from others and theirs from you. */
export function ReadReceiptsRow() {
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    dmApi.preferences(controller.signal)
      .then(({ readReceipts }) => setEnabled(readReceipts))
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(dmError(reason)); });
    return () => controller.abort();
  }, []);

  async function change(checked: boolean) {
    setBusy(true);
    setError("");
    const previous = enabled;
    setEnabled(checked);
    try {
      await dmApi.setReadReceipts(checked);
    } catch (reason) {
      setEnabled(previous);
      setError(dmError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p id="read-receipts-label" className="text-sm font-medium">Read receipts</p>
          <p id="read-receipts-description" className="mt-0.5 text-sm text-muted-foreground">
            Let people see when you’ve read their messages. If you turn this off, you won’t see theirs either.
          </p>
        </div>
        <Switch
          aria-labelledby="read-receipts-label"
          aria-describedby="read-receipts-description"
          checked={enabled ?? true}
          disabled={busy || enabled === undefined}
          onCheckedChange={(checked) => void change(checked)}
        />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
