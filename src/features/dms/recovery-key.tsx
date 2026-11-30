import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, KeyRound, LoaderCircle, ShieldCheck, Upload, X } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { writeClipboard } from "@/lib/clipboard";
import { dmApi, dmError, type OwnDevice } from "./dm-api";
import { backfillDevice } from "./dm-backfill";
import {
  RecoveryFileError, exportRecovery, fingerprint, formatCode, generateDevice, importRecovery, matchDevice,
  signApproval, signRevocation, verifyDirectory, type LocalDevice,
} from "./dm-crypto";

const requiredKey = (userId: string) => `ysocial:recovery-required:${userId}`;
const snoozeKey = "ysocial:recovery-banner-snoozed";
const snoozeMs = 7 * 86_400_000;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function requireRecovery(userId: string) {
  try { storage()?.setItem(requiredKey(userId), "1"); } catch { return; }
}

export function recoveryRequired(userId: string) {
  try { return storage()?.getItem(requiredKey(userId)) === "1"; } catch { return false; }
}

function clearRequired(userId: string) {
  try { storage()?.removeItem(requiredKey(userId)); } catch { return; }
}

export const activeRecovery = (devices: OwnDevice[]) =>
  devices.find((entry) => entry.recovery && !entry.revokedAt && entry.approval);

type Draft = { device: LocalDevice; file: string; id: string };

export function RecoverySetup({ actor, replacing, onDone, onCancel }: {
  actor: LocalDevice;
  replacing?: OwnDevice;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [saved, setSaved] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const device = await generateDevice(actor.userId, true);
        const [file, code] = await Promise.all([exportRecovery(device), fingerprint(device)]);
        setDraft({ device, file, id: formatCode(code.slice(0, 12)) });
      } catch (reason) {
        setError(dmError(reason));
      }
    })();
  }, [actor.userId]);

  function download() {
    if (!draft) return;
    const url = URL.createObjectURL(new Blob([draft.file], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "ysocial-chat-recovery-key.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  }

  async function copy() {
    if (!draft) return;
    try {
      await writeClipboard(draft.file);
      setCopied(true);
      setSaved(true);
    } catch {
      setError("Could not copy the key. Download the file instead.");
    }
  }

  async function finish() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      await dmApi.registerRecovery(draft.device);
      await dmApi.deviceAction(draft.device.id, "approve", actor.id, await signApproval(actor, draft.device));
      if (replacing) await dmApi.deviceAction(replacing.id, "revoke", actor.id, await signRevocation(actor, replacing.id));
      clearRequired(actor.userId);
      onDone();
    } catch (reason) {
      setError(dmError(reason));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        This file is the only way to get your chats back if you lose every verified browser. Keep it somewhere safe,
        like a password manager. Anyone who has it and can sign in to your account can read your messages, and we can't recover it for you.
      </p>
      {!draft && !error && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Creating your recovery key…
        </p>
      )}
      {draft && (
        <>
          <div className="rounded-xl border border-border bg-muted/40 p-3">
            <p className="text-xs font-medium text-muted-foreground">Recovery key ID</p>
            <code className="mt-1 block font-mono text-sm tracking-wide">{draft.id}</code>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={download}><Download aria-hidden="true" /> Download recovery key</Button>
            <Button type="button" variant="outline" onClick={() => void copy()}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} Copy key
            </Button>
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <Checkbox checked={confirmed} disabled={!saved} onCheckedChange={(checked) => setConfirmed(checked === true)} className="mt-0.5" />
            <span className={saved ? "" : "text-muted-foreground"}>I saved my recovery key somewhere safe.</span>
          </label>
        </>
      )}
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>}
        <Button type="button" disabled={!draft || !confirmed || busy} onClick={() => void finish()}>
          {busy && <LoaderCircle aria-hidden="true" className="animate-spin" />} Turn on recovery key
        </Button>
      </div>
    </div>
  );
}

export function RecoveryCard({ actor, devices, busy, onChanged, onRemove }: {
  actor: LocalDevice;
  devices: OwnDevice[];
  busy: boolean;
  onChanged: () => void;
  onRemove: (device: OwnDevice) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const current = activeRecovery(devices);
  return (
    <section aria-labelledby="recovery-heading" className="space-y-2">
      <h2 id="recovery-heading" className="text-sm font-semibold">Recovery key</h2>
      <div className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
            {current ? <ShieldCheck aria-hidden="true" className="size-4.5" /> : <KeyRound aria-hidden="true" className="size-4.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{current ? "Recovery key is on" : "No recovery key yet"}</p>
            <p className="text-sm text-muted-foreground">
              {current
                ? `Created ${new Date(current.createdAt).toLocaleDateString()}. Use the file on a new browser if you lose every verified one.`
                : "Without it, losing every verified browser means starting over with an empty message history."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={busy} onClick={() => setOpen(true)}>{current ? "Replace key" : "Create recovery key"}</Button>
          {current && (
            <Button
              type="button" size="sm" variant="ghost" disabled={busy}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => void onRemove(current)}
            >
              Remove key
            </Button>
          )}
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{current ? "Replace your recovery key" : "Create a recovery key"}</DialogTitle>
            <DialogDescription>{current ? "The previous file stops working once the new key is on." : "Save the file before you continue."}</DialogDescription>
          </DialogHeader>
          {open && (
            <RecoverySetup
              actor={actor}
              replacing={current}
              onCancel={() => setOpen(false)}
              onDone={() => { setOpen(false); onChanged(); }}
            />
          )}
          <DialogFooter className="hidden" />
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function RecoveryRequiredScreen({ actor, onDone }: { actor: LocalDevice; onDone: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))] sm:px-6">
        <div className="space-y-3 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
            <KeyRound aria-hidden="true" className="size-6" />
          </span>
          <h1 className="text-xl font-semibold">Save your recovery key</h1>
        </div>
        <RecoverySetup actor={actor} onDone={onDone} />
      </div>
    </div>
  );
}

export function RecoveryRestore({ userId, device, onRestored }: {
  userId: string;
  device: LocalDevice;
  onRestored: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function restore(file: File) {
    setBusy(true);
    setError("");
    try {
      if (file.size > 20_000) throw new RecoveryFileError("This is not a recovery key file.");
      const recovery = await importRecovery(await file.text());
      if (recovery.userId !== userId) throw new RecoveryFileError("This recovery key belongs to a different account.");
      const { devices } = await dmApi.devices();
      const entry = devices.find(({ id }) => id === recovery.id);
      if (!entry?.recovery || entry.revokedAt || !entry.approval || !matchDevice(recovery, entry))
        throw new RecoveryFileError("This recovery key is no longer active. Use the newest recovery key file.");
      const directory = await verifyDirectory(userId, devices);
      if (!directory?.verified.has(recovery.id)) throw new RecoveryFileError("This recovery key could not be verified.");
      await dmApi.deviceAction(device.id, "approve", recovery.id, await signApproval(recovery, device));
      await backfillDevice(recovery, device).catch(() => undefined);
      onRestored();
    } catch (reason) {
      setError(reason instanceof RecoveryFileError ? reason.message : dmError(reason));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
      <p className="font-medium">Have a recovery key?</p>
      <p className="text-muted-foreground">Load your recovery key file to verify this browser and get your messages back.</p>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Recovery key file"
        onChange={(event) => { const file = event.target.files?.[0]; if (file) void restore(file); }}
      />
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Upload aria-hidden="true" />} Use recovery key
      </Button>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}

export function RecoveryBanner({ signedIn }: { signedIn: boolean }) {
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    try {
      const snoozed = Number(storage()?.getItem(snoozeKey) ?? 0);
      if (snoozed && Date.now() - snoozed < snoozeMs) return;
    } catch {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      dmApi.devices(controller.signal).then(
        ({ devices }) => {
          const chatting = devices.some((entry) => !entry.recovery && !entry.revokedAt && (entry.root || entry.approval));
          if (!controller.signal.aborted) setNeeded(chatting && !activeRecovery(devices));
        },
        () => undefined,
      );
    }, 4000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [signedIn]);
  if (!signedIn || !needed) return null;
  return (
    <div data-top-banner="" className="relative z-40 flex shrink-0 items-center justify-center gap-2 border-b border-primary/20 bg-primary/10 px-10 py-2 text-center text-sm">
      <p>
        Back up your chats with a recovery key.{" "}
        <Link to="/messages/devices" onClick={() => setNeeded(false)} className="font-medium underline underline-offset-2 hover:text-primary">
          Set it up
        </Link>
      </p>
      <button
        type="button"
        aria-label="Remind me later"
        onClick={() => {
          try { storage()?.setItem(snoozeKey, String(Date.now())); } catch { return; } finally { setNeeded(false); }
        }}
        className="absolute right-2 rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-foreground"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
