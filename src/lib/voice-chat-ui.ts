import { useSyncExternalStore } from "react";

let large = false;
const listeners = new Set<() => void>();

export function setVoiceChatLarge(next: boolean) {
  if (large === next) return;
  large = next;
  for (const listener of listeners) listener();
}

export function useVoiceChatLarge() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => large,
    () => false,
  );
}
