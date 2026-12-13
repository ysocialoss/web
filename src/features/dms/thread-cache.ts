import type { Context, DisplayMessage } from "./dm-context";

export type ThreadSnapshot<Context, Message> = {
  context: Context;
  messages: Message[];
  more: boolean;
  cursor: string | undefined;
};

export function createThreadCache<Context, Message>(limit = 20, keep = 150) {
  const entries = new Map<string, ThreadSnapshot<Context, Message>>();
  return {
    read(key: string) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      entries.delete(key);
      entries.set(key, entry);
      return entry;
    },
    write(key: string, snapshot: ThreadSnapshot<Context, Message>) {
      const trimmed = snapshot.messages.length > keep;
      entries.delete(key);
      entries.set(key, trimmed ? { ...snapshot, messages: snapshot.messages.slice(-keep), more: true } : snapshot);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function keepSame<Message extends { id: string }>(previous: readonly Message[] | undefined, next: Message[], same: (a: Message, b: Message) => boolean = sameJson) {
  if (!previous?.length) return next;
  const known = new Map(previous.map((message) => [message.id, message]));
  let unchanged = previous.length === next.length;
  const merged = next.map((message, index) => {
    const before = known.get(message.id);
    const kept = before && (before === message || same(before, message)) ? before : message;
    if (kept !== previous[index]) unchanged = false;
    return kept;
  });
  return unchanged ? (previous as Message[]) : merged;
}

export const threadCache = createThreadCache<Context, DisplayMessage>();
