import { AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { DmUser } from "./dm-api";
import { nameOf, PersonAvatar } from "./message-row";

/** A group's name, or its members' first names when it has none. */
export function groupTitle(name: string | null | undefined, members: DmUser[], selfId: string) {
  if (name?.trim()) return name.trim();
  const others = members.filter(({ id }) => id !== selfId);
  if (!others.length) return "Just you";
  const names = others.map((member) => nameOf(member).split(/\s+/u)[0]!);
  return names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
}

/** Overlapping avatars of the people in a chat, with a "+N" for anyone past the first few. */
export function PeopleAvatars({ people, size = "sm", max = 3, className }: {
  people: DmUser[];
  size?: "sm" | "default" | "lg";
  max?: number;
  className?: string;
}) {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const hidden = people.length - shown.length;
  return (
    <AvatarGroup role="img" aria-label={`${people.length} ${people.length === 1 ? "person" : "people"}`} className={className}>
      {shown.map((person) => <PersonAvatar key={person.id} user={person} size={size} />)}
      {hidden > 0 && <AvatarGroupCount className="text-xs">+{hidden}</AvatarGroupCount>}
    </AvatarGroup>
  );
}

const tileSize = { sm: "size-6", default: "size-8", lg: "size-10" } as const;

/**
 * A group's picture: one square tile split into a grid of the other members' avatars.
 * Two people sit side by side, three or four fill a 2×2 grid and larger groups a 3×3 one; empty cells stay black.
 */
export function GroupAvatar({ members, selfId, size = "default", className }: {
  members: DmUser[];
  selfId: string;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  const others = members.filter(({ id }) => id !== selfId);
  const people = others.length ? others : members.slice(0, 1);
  const columns = people.length === 1 ? 1 : people.length <= 4 ? 2 : 3;
  // Two people split the tile in half; otherwise the grid is square and leftover cells stay black.
  const rows = people.length === 2 ? 1 : columns;
  const cells = columns * rows;
  return (
    <span
      role="img"
      aria-label={`${people.length} ${people.length === 1 ? "person" : "people"}`}
      data-slot="group-avatar"
      className={cn(
        "relative grid shrink-0 gap-px overflow-hidden rounded-[30%] bg-black [corner-shape:squircle]",
        columns === 2 ? "grid-cols-2" : columns === 3 ? "grid-cols-3" : "grid-cols-1",
        rows === 2 ? "grid-rows-2" : rows === 3 ? "grid-rows-3" : "grid-rows-1",
        tileSize[size],
        className,
      )}
    >
      {Array.from({ length: cells }, (_, index) => {
        const person = people[index];
        return person
          ? <PersonAvatar key={person.id} user={person} className="size-full rounded-none [corner-shape:round] after:hidden" />
          : <span key={`empty-${index}`} data-slot="group-avatar-empty" className="bg-black" />;
      })}
    </span>
  );
}
