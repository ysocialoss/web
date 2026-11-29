import { CheckCheck, Clock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DisplayName } from "@/components/display-name";
import type { DmMember } from "./dm-api";
import type { DisplayMessage } from "./dm-context";
import { nameOf, PersonAvatar } from "./message-row";

const readFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * Who has read one of your messages. Members who joined after it, or who don't share receipts,
 * are left out of "Not read yet" only when they couldn't have seen it.
 */
export function MessageInfo({ message, members, selfId, receiptsOn, onClose }: {
  message: DisplayMessage | null;
  members: DmMember[];
  selfId: string;
  receiptsOn: boolean;
  onClose: () => void;
}) {
  const audience = message ? members.filter((member) => member.id !== selfId && member.id !== message.senderId
    && BigInt(member.joinedSequence) < BigInt(message.sequence)) : [];
  const readers = message ? message.readBy.flatMap((receipt) => {
    const member = audience.find(({ id }) => id === receipt.userId);
    return member ? [{ member, readAt: receipt.readAt }] : [];
  }) : [];
  const unread = audience.filter(({ id }) => !readers.some(({ member }) => member.id === id));
  return (
    <Dialog open={!!message} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Message info</DialogTitle>
        {message && <DialogDescription>Sent {readFormat.format(new Date(message.createdAt))}</DialogDescription>}
        {!receiptsOn ? (
          <p className="text-sm text-muted-foreground">Read receipts are off. Turn them on in Settings to see who has read your messages.</p>
        ) : (
          <div className="space-y-4">
            <section aria-label="Read by" className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <CheckCheck aria-hidden="true" className="size-3.5" /> read by
              </h3>
              {readers.length ? (
                <ul className="space-y-2">
                  {readers.map(({ member, readAt }) => (
                    <li key={member.id} className="flex items-center gap-2.5">
                      <PersonAvatar user={member} className="size-8" />
                      <DisplayName user={member} name={nameOf(member)} className="min-w-0 flex-1 truncate text-sm font-medium" />
                      <time dateTime={readAt} className="shrink-0 text-xs text-muted-foreground">{readFormat.format(new Date(readAt))}</time>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No one yet.</p>}
            </section>
            {unread.length > 0 && (
              <section aria-label="Not read yet" className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Clock aria-hidden="true" className="size-3.5" /> not read yet
                </h3>
                <ul className="space-y-2">
                  {unread.map((member) => (
                    <li key={member.id} className="flex items-center gap-2.5 opacity-70">
                      <PersonAvatar user={member} className="size-8" />
                      <DisplayName user={member} name={nameOf(member)} className="min-w-0 flex-1 truncate text-sm" />
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">People who turned read receipts off show here too.</p>
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
