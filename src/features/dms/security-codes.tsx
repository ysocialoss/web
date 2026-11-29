import { useEffect, useState, type ReactElement } from "react";
import { DisplayName } from "@/components/display-name";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { Context } from "./dm-context";
import { fingerprint, formatCode } from "./dm-crypto";
import { nameOf, PersonAvatar } from "./message-row";

/**
 * Everyone's chat security code, for comparing outside the app. Opened from the Messages list,
 * so it stacks on the long-press drawer instead of entering the chat.
 */
export function SecurityCodes({ context, trigger, open, onOpenChange }: {
  context: Context;
  trigger: ReactElement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [codes, setCodes] = useState<Map<string, string>>();
  useEffect(() => {
    if (!open) return;
    let current = true;
    void Promise.all(context.people.map(async ({ member, directory }) =>
      [member.id, directory ? formatCode(await fingerprint(directory.root)) : ""] as const))
      .then((entries) => { if (current) setCodes(new Map(entries)); });
    return () => { current = false; };
  }, [open, context]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={trigger} />
      <DialogContent className="gap-4 sm:max-w-md">
        <div>
          <DialogTitle>Security codes</DialogTitle>
          <DialogDescription>Compare these with each person outside this app.</DialogDescription>
        </div>
        <ul className="space-y-3">
          {context.people.map(({ member, identity }) => (
            <li key={member.id} className="flex items-start gap-2.5">
              <PersonAvatar user={member} className="size-8" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <DisplayName user={member} name={nameOf(member)} className="block truncate text-sm font-medium" />
                {codes?.get(member.id)
                  ? <code className="block font-mono text-xs wrap-anywhere text-muted-foreground">{codes.get(member.id)}</code>
                  : <p className="text-xs text-muted-foreground">{codes ? "No verified device yet." : "Loading…"}</p>}
                {identity && <p className="text-xs text-destructive">This code changed. Open the chat to confirm it.</p>}
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
