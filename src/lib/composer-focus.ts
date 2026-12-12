const listeners = new Set<() => void>();

export function requestComposerFocus() {
  for (const listener of listeners) listener();
}

export function onComposerFocusRequest(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type FocusState = {
  coarse: boolean;
  active: Element | null;
  target: Element;
  scroller: Element | null;
  selecting: boolean;
  popupOpen: boolean;
};

export function shouldFocusComposer({ coarse, active, target, scroller, selecting, popupOpen }: FocusState) {
  if (coarse || selecting || popupOpen || active === target) return false;
  if (!active || active === active.ownerDocument?.body || active === scroller) return true;
  if (active.matches("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return false;
  if (active.matches(":focus-visible")) return false;
  return !active.closest("[role=dialog], [role=menu], [role=listbox]");
}
