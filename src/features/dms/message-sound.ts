import { useEffect } from "react";
import { playMessageSound, unlockMessageSound } from "@/lib/message-sound";
import { isDoNotDisturb } from "@/lib/presence";
import { findMentions } from "@/features/feed/mention-text";
import { dmApi } from "./dm-api";
import { decryptPage, readContext } from "./dm-context";
import { subscribeDm } from "./dm-live";
import { readLocalDevice } from "./dm-storage";

const FRESH_MS = 60_000;
const REMEMBERED = 200;

function watching(conversationId: string) {
  return location.pathname === `/messages/${conversationId}` && document.hasFocus() && !document.hidden;
}

export function useMessageSound(userId: string | null, handle: string | null) {
  useEffect(() => (userId ? unlockMessageSound() : undefined), [userId]);
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const seen = new Set<string>();
    const wanted = handle?.toLowerCase() ?? null;
    let muted = new Set<string>();
    const loadMuted = () => {
      dmApi.mutedIds(controller.signal).then(({ ids }) => { muted = new Set(ids); }).catch(() => undefined);
    };
    async function consider(conversationId: string) {
      const signal = controller.signal;
      const local = await readLocalDevice(userId!);
      if (!local || signal.aborted) return;
      const { messages } = await dmApi.messages(conversationId, local, undefined, signal);
      const newest = messages.reduce<(typeof messages)[number] | undefined>(
        (best, message) => !best || BigInt(message.sequence) > BigInt(best.sequence) ? message : best, undefined);
      if (!newest || seen.has(newest.id)) return;
      seen.add(newest.id);
      if (seen.size > REMEMBERED) seen.delete(seen.values().next().value!);
      if (newest.senderId === userId || newest.kind === "system" || newest.system) return;
      if (Date.now() - Date.parse(newest.createdAt) > FRESH_MS) return;
      if (newest.readBy.some((receipt) => receipt.userId === userId)) return;
      if (watching(conversationId) || isDoNotDisturb()) return;
      const context = await readContext(conversationId, local, signal);
      if (context.kind === "group") {
        const [opened] = await decryptPage(conversationId, local, context, [newest]);
        if (!wanted || !opened?.text || !findMentions(opened.text).some((match) => match.handle === wanted)) return;
      }
      if (!signal.aborted) playMessageSound();
    }
    loadMuted();
    const unsubscribe = subscribeDm(userId, (event) => {
      if (event.type === "ready" || (event.type === "conversation" && event.roster)) loadMuted();
      if (event.type !== "conversation" || event.message || event.read || event.receipts || event.roster) return;
      if (muted.has(event.id) || watching(event.id) || isDoNotDisturb()) return;
      void consider(event.id).catch(() => undefined);
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [userId, handle]);
}
