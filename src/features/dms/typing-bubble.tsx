import type { DmUser } from "./dm-api";
import { PeopleAvatars } from "./group-avatar";
import { nameOf } from "./message-row";

const names = new Intl.ListFormat(undefined, { type: "conjunction" });

/** Everyone typing right now, shown as one bubble with their avatars stacked. */
export function TypingBubble({ users }: { users: DmUser[] }) {
  return (
    <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2.5 px-2 pt-2 pb-1">
      <PeopleAvatars people={users} size="sm" className="self-end justify-self-center" />
      <div role="status" className="origin-bottom-left animate-[typing-pop_320ms_cubic-bezier(0.34,1.56,0.64,1)_both] motion-reduce:animate-none">
        <span className="sr-only">{names.format(users.map(nameOf))} {users.length === 1 ? "is" : "are"} typing</span>
        <span aria-hidden="true" className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-muted px-3.5 py-3">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-1.5 rounded-full bg-muted-foreground animate-[typing-dot_1.2s_ease-in-out_infinite] motion-reduce:animate-none motion-reduce:opacity-70"
              style={{ animationDelay: `${dot * 160}ms` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
