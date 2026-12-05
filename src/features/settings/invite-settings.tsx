import { useCallback, useEffect, useState } from "react";
import { Check, Copy, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-manager";
import { api, errorMessage, type Invite, type InviteList } from "@/lib/api";
import { writeClipboard } from "@/lib/clipboard";
import { SettingsGroup } from "./settings-group";

const inviteLink = (code: string) => `${window.location.origin}/invite/${code}`;

function InviteRow({
  invite,
  onRevoke,
  busy,
}: {
  invite: Invite;
  onRevoke: (invite: Invite) => void;
  busy: boolean;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const expires = new Date(invite.expiresAt).toLocaleDateString();
  if (invite.redeemedBy) {
    return (
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            Joined as @{invite.redeemedBy.handle}
          </p>
          <p className="text-xs text-muted-foreground">
            {invite.redeemedAt ? new Date(invite.redeemedAt).toLocaleDateString() : ""}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2">
        <code className="block min-w-0 flex-1 truncate rounded-md bg-muted px-2 py-1.5 text-xs select-all">
          {inviteLink(invite.code)}
        </code>
        <IconButton
          label={copied ? "Copied" : "Copy invite link"}
          size="icon-sm"
          onClick={() =>
            void writeClipboard(inviteLink(invite.code)).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? <Check className="text-primary" /> : <Copy />}
        </IconButton>
        <IconButton
          label="Revoke invite"
          size="icon-sm"
          disabled={busy}
          onClick={() => onRevoke(invite)}
        >
          <Trash2 />
        </IconButton>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Expires {expires}</p>
    </div>
  );
}

export function InviteSettings() {
  const [list, setList] = useState<InviteList | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.invites(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setList(result);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [attempt]);

  async function create() {
    setBusy(true);
    try {
      await api.createInvite();
      load();
    } catch (reason) {
      toast.add({ type: "error", title: errorMessage(reason) });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(invite: Invite) {
    setBusy(true);
    try {
      await api.revokeInvite(invite.id);
      load();
    } catch (reason) {
      toast.add({ type: "error", title: errorMessage(reason) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsGroup
      title="Invites"
      description="Invite people so they can join without waiting for approval. Each link works once and expires after 30 days."
    >
      {failed ? (
        <div className="flex items-center gap-3 px-4 py-3.5">
          <p className="min-w-0 flex-1 text-sm text-destructive">
            Could not load your invites.
          </p>
          <Button size="sm" variant="ghost" onClick={load}>
            Retry
          </Button>
        </div>
      ) : !list ? (
        <div className="px-4 py-3.5">
          <Skeleton className="h-9 w-full" />
        </div>
      ) : (
        <>
          <div className="flex items-center gap-4 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {list.remaining === 1 ? "1 invite left" : `${list.remaining} invites left`}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {list.used} of {list.allowance} used
              </p>
            </div>
            <Button
              size="sm"
              disabled={busy || list.remaining === 0}
              onClick={() => void create()}
            >
              {busy ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus aria-hidden="true" />
              )}
              Create link
            </Button>
          </div>
          {list.invites.map((invite) => (
            <InviteRow
              key={invite.id}
              invite={invite}
              busy={busy}
              onRevoke={(target) => void revoke(target)}
            />
          ))}
        </>
      )}
    </SettingsGroup>
  );
}
