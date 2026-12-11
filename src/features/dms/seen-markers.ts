export type SeenReceipt = { userId: string; readAt: string };
export type SeenInput = { id: string; senderId: string; createdAt: string; system?: unknown; readBy: SeenReceipt[] };

export function seenPositions(messages: readonly SeenInput[], selfId: string) {
  const latest = new Map<string, { messageId: string; receipt: SeenReceipt }>();
  for (const message of messages) {
    if (message.system) continue;
    for (const receipt of message.readBy) {
      if (receipt.userId !== selfId && receipt.userId !== message.senderId) latest.set(receipt.userId, { messageId: message.id, receipt });
    }
    if (message.senderId !== selfId) {
      latest.set(message.senderId, { messageId: message.id, receipt: { userId: message.senderId, readAt: message.createdAt } });
    }
  }
  return latest;
}
