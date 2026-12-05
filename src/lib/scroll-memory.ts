// Remembers the main scroller's position per history entry, so going back
// lands where the user left instead of at the top.
export type ScrollAnchor = { id: string; offset: number };
type Position = { top: number; anchor?: ScrollAnchor };

const positions = new Map<string, Position>();
const LIMIT = 200;

export function rememberScroll(key: string, top: number) {
  positions.delete(key);
  positions.set(key, { top });
  if (positions.size > LIMIT) {
    const oldest = positions.keys().next().value;
    if (oldest !== undefined) positions.delete(oldest);
  }
}

export function rememberAnchor(key: string, anchor: ScrollAnchor | undefined) {
  const position = positions.get(key);
  if (position) position.anchor = anchor;
}

export const recallScroll = (key: string) => positions.get(key);

export function findScrollAnchor(scroller: HTMLElement): ScrollAnchor | undefined {
  const posts = scroller.querySelectorAll<HTMLElement>("[data-feed-post]");
  const top = scroller.getBoundingClientRect().top;
  let low = 0;
  let high = posts.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (posts[middle].getBoundingClientRect().bottom > top + 1) {
      found = middle;
      high = middle - 1;
    } else low = middle + 1;
  }
  const element = posts[found];
  const id = element?.dataset.feedPost;
  if (!id) return undefined;
  return { id, offset: element.getBoundingClientRect().top - top };
}

export function anchorTarget(scroller: HTMLElement, anchor: ScrollAnchor) {
  const element = scroller.querySelector<HTMLElement>(`[data-feed-post="${CSS.escape(anchor.id)}"]`);
  if (!element) return undefined;
  return (
    scroller.scrollTop +
    element.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    anchor.offset
  );
}
