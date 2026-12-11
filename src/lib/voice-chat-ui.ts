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

let dock: HTMLElement | null = null;
const dockListeners = new Set<() => void>();

export function setVoiceChatDock(next: HTMLElement | null) {
  if (dock === next) return;
  dock = next;
  for (const listener of dockListeners) listener();
}

export function useVoiceChatDock() {
  return useSyncExternalStore(
    (listener) => {
      dockListeners.add(listener);
      return () => {
        dockListeners.delete(listener);
      };
    },
    () => dock,
    () => null,
  );
}

let listDock: HTMLElement | null = null;
const listDockListeners = new Set<() => void>();

export function setVoiceChatListDock(next: HTMLElement | null) {
  if (listDock === next) return;
  listDock = next;
  for (const listener of listDockListeners) listener();
}

export function useVoiceChatListDock() {
  return useSyncExternalStore(
    (listener) => {
      listDockListeners.add(listener);
      return () => {
        listDockListeners.delete(listener);
      };
    },
    () => listDock,
    () => null,
  );
}

let fullscreenRequests = 0;
const fullscreenListeners = new Set<() => void>();

export function requestVoiceChatFullscreen() {
  fullscreenRequests++;
  for (const listener of fullscreenListeners) listener();
}

export function useVoiceChatFullscreenRequests() {
  return useSyncExternalStore(
    (listener) => {
      fullscreenListeners.add(listener);
      return () => {
        fullscreenListeners.delete(listener);
      };
    },
    () => fullscreenRequests,
    () => 0,
  );
}
