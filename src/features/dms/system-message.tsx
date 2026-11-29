import type { DmUser, SystemEvent } from "./dm-api";
import { nameOf } from "./message-row";

const list = new Intl.ListFormat(undefined, { type: "conjunction" });

/** Plain-language text for a group event, naming the viewer "you". */
export function systemText(event: SystemEvent, people: ReadonlyMap<string, DmUser>, selfId: string) {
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
  }
}

export function SystemMessage({ event, people, selfId }: { event: SystemEvent; people: ReadonlyMap<string, DmUser>; selfId: string }) {
  return (
    <p className="mx-auto my-2 w-fit max-w-[90%] rounded-full bg-muted/60 px-3 py-1 text-center text-xs text-muted-foreground">
      {systemText(event, people, selfId)}
    </p>
  );
}
