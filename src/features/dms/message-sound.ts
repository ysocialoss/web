import { useEffect } from "react";
import { playMessageSound } from "@/lib/message-sound";
import { isDoNotDisturb } from "@/lib/presence";
import { findMentions } from "@/features/feed/mention-text";
import { dmApi } from "./dm-api";
import { decryptPage, readContext } from "./dm-context";
import { subscribeDm } from "./dm-live";
import { readLocalDevice } from "./dm-storage";

const FRESH_MS = 60_000;
const REMEMBERED = 200;

export function useMessageSound(userId: string | null, handle: string | null) {
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const seen = new Set<string>();
    const wanted = handle?.toLowerCase() ?? null;
    let device: ReturnType<typeof readLocalDevice> | undefined;
    async function consider(conversationId: string, messageId: string) {
      const signal = controller.signal;
      device ??= readLocalDevice(userId!);
      const local = await device;
      if (!local || signal.aborted) return;
      const { message } = await dmApi.message(conversationId, messageId, local, signal);
      if (message.senderId === userId || message.kind === "system" || message.system || message.editedAt) return;
      if (Date.now() - Date.parse(message.createdAt) > FRESH_MS) return;
      const watching = location.pathname === `/messages/${conversationId}` && document.hasFocus() && !document.hidden;
      if (watching || isDoNotDisturb()) return;
      const context = await readContext(conversationId, local, signal);
      if (context.kind === "group") {
        const [opened] = await decryptPage(conversationId, local, context, [message]);
        if (!wanted || !opened?.text || !findMentions(opened.text).some((match) => match.handle === wanted)) return;
      }
      if (!signal.aborted) playMessageSound();
    }
    const unsubscribe = subscribeDm(userId, (event) => {
      if (event.type !== "conversation" || !event.message || seen.has(event.message)) return;
      seen.add(event.message);
      if (seen.size > REMEMBERED) seen.delete(seen.values().next().value!);
      void consider(event.id, event.message).catch(() => undefined);
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [userId, handle]);
}
