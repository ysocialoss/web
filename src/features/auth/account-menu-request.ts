const listeners = new Set<() => void>();

export function requestAccountMenu() {
  for (const listener of listeners) listener();
}

export function onAccountMenuRequest(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
