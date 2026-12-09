import { ShieldCheck } from "lucide-react";
import type { DmUser, SystemEvent } from "./dm-api";
import { nameOf } from "./message-row";

const list = new Intl.ListFormat(undefined, { type: "conjunction" });

/** Plain-language text for a group event, naming the viewer "you". */
export function systemText(event: SystemEvent, people: ReadonlyMap<string, DmUser>, selfId: string, group = true) {
  const who = (id: string, start = false) => {
    if (id === selfId) return start ? "You" : "you";
    const person = people.get(id);
    return person ? nameOf(person) : "Someone";
  };
  const actor = who(event.actorId, true);
  const targets = list.format((event.targetIds ?? []).map((id) => who(id)));
  switch (event.type) {
    case "created": return event.name ? `${actor} created “${event.name}” with ${targets}` : `${actor} created the group with ${targets}`;
    case "added": return `${actor} added ${targets}`;
    case "removed": return `${actor} removed ${targets}`;
    case "left": return `${actor} left the group`;
    case "renamed": return event.name ? `${actor} renamed the group to “${event.name}”` : `${actor} removed the group name`;
    case "promoted": return `${actor} made ${targets} an owner`;
    case "demoted": return `${actor} removed ${targets} as owner`;
    case "identity_changed": return group
      ? `${actor}’s security code changed. Tap to view.`
      : `Your security code with ${actor} changed. Tap to view.`;
  }
}

export function SystemMessage({ event, people, selfId, group, onShowCode }: {
  event: SystemEvent;
  people: ReadonlyMap<string, DmUser>;
  selfId: string;
  group: boolean;
  onShowCode: () => void;
}) {
  // Like WhatsApp's note, but quieter: nothing to accept, a tap just shows the code to compare.
  if (event.type === "identity_changed") return (
    <button type="button" onClick={onShowCode}
      className="mx-auto my-2 flex w-fit max-w-[90%] items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-center text-xs text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
      <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
      {systemText(event, people, selfId, group)}
    </button>
  );
  return (
    <p className="mx-auto my-2 w-fit max-w-[90%] rounded-full bg-muted/60 px-3 py-1 text-center text-xs text-muted-foreground">
      {systemText(event, people, selfId)}
    </p>
  );
}
