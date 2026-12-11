import { useState, type ReactElement } from "react";
import { Crown, UserMinus, UserPlus } from "lucide-react";
import { DisplayName } from "@/components/display-name";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { dmApi, dmError, groupLimit, type DmMember } from "./dm-api";
import type { Context } from "./dm-context";
import type { LocalDevice } from "./dm-crypto";
import { GroupAvatar, groupTitle } from "./group-avatar";
import { nameOf, PersonAvatar } from "./message-row";
import { NewMessageDialog } from "./new-message-dialog";

// People added together share a join time, so the list leads with the owner, then admins.
const roleOrder = { owner: 0, admin: 1, member: 2 } as const;

/** Members, roles and settings for a group chat. Owners and admins manage it; leaving is in the chat's menu. */
export function GroupInfo({ open, onOpenChange, context, device, onChange, trigger }: {
  open: boolean;
  /** Opens the panel from inside another drawer, so on phones it stacks on top of that menu. */
  trigger?: ReactElement;
  onOpenChange: (open: boolean) => void;
  context: Context;
  device: LocalDevice;
  onChange: () => void;
}) {
  const { id, self, members } = context;
  // Owners are equals: any of them manages the group, and none can remove another.
  const manager = self.status === "accepted" && self.role === "owner";
  const [name, setName] = useState(context.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  async function run(action: () => Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      onChange();
      return true;
    } catch (reason) {
      setError(dmError(reason));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const canRemove = (member: DmMember) => manager && member.id !== self.id && member.role !== "owner";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className="gap-4 sm:max-w-md">
        <div className="flex items-center gap-3">
          <GroupAvatar members={members} selfId={self.id} className="size-12" />
          <div className="min-w-0">
            <DialogTitle className="truncate">{groupTitle(context.name, members, self.id)}</DialogTitle>
            <DialogDescription>{members.length} of {groupLimit} people</DialogDescription>
          </div>
        </div>
        {manager && (
          <form className="flex gap-2" onSubmit={(event) => {
            event.preventDefault();
            const next = name.trim() || null;
            if (next !== context.name) void run(() => dmApi.rename(id, next, device));
          }}>
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} placeholder="Group name" aria-label="Group name" />
            <Button type="submit" variant="outline" disabled={busy || (name.trim() || null) === context.name}>Save</Button>
          </form>
        )}
        <section aria-label="Members" className="space-y-1">
          <div className="flex items-center justify-between">
            <h3 className="text-xs text-muted-foreground">people</h3>
            {manager && members.length < groupLimit && (
              <Button size="sm" variant="ghost" onClick={() => setAdding(true)}><UserPlus aria-hidden="true" /> Add</Button>
            )}
          </div>
          <ul className="-mx-1 max-h-80 space-y-0.5 overflow-y-auto overscroll-contain">
            {[...members].sort((a, b) => roleOrder[a.role] - roleOrder[b.role]).map((member) => {
              const items = [
                ...(manager && member.id !== self.id && member.role !== "owner" ? [{
                  label: "Make owner", icon: Crown, kind: "action" as const, onClick: () => void run(() => dmApi.makeOwner(id, member.id, device)),
                }] : []),
                ...(canRemove(member) ? [{
                  label: "Remove from group", icon: UserMinus, kind: "action" as const, destructive: true,
                  onClick: () => void run(() => dmApi.removeMember(id, member.id, device)),
                }] : []),
              ];
              return (
                <li key={member.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                  <PersonAvatar user={member} status className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      <DisplayName user={member} name={nameOf(member)} />
                      {member.role === "owner" && (
                        <Crown role="img" aria-label="Owner" className="ml-1 inline size-3.5 -translate-y-px fill-yellow-400 text-yellow-500" />
                      )}
                      {member.id === self.id && <span className="text-muted-foreground"> (you)</span>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{member.handle}{member.status === "pending" ? " · Invited" : ""}
                    </span>
                  </span>
                  {items.length > 0 && (
                    <ActionMenu
                      title={nameOf(member)}
                      trigger={<IconButton label={`Options for ${nameOf(member)}`} size="icon-sm" disabled={busy}><span aria-hidden="true" className="leading-none">⋯</span></IconButton>}
                      items={items}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <NewMessageDialog
          open={adding}
          onOpenChange={setAdding}
          device={device}
          selfId={self.id}
          onOpened={onChange}
          addToGroup={{
            memberIds: members.map((member) => member.id),
            onSubmit: async (users) => {
              await dmApi.addMembers(id, users.map(({ handle }) => handle), device);
              onChange();
            },
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
