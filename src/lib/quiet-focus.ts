type Focusable = Pick<HTMLElement, "setAttribute" | "removeAttribute" | "addEventListener" | "removeEventListener">;

export const QUIET_FOCUS = "data-quiet-focus";

export function quietFocus(element: Focusable | null | undefined) {
  if (!element) return () => undefined;
  element.setAttribute(QUIET_FOCUS, "");
  const clear = () => {
    element.removeAttribute(QUIET_FOCUS);
    element.removeEventListener("blur", clear);
    element.removeEventListener("keydown", clear);
  };
  element.addEventListener("blur", clear);
  element.addEventListener("keydown", clear);
  return clear;
}
