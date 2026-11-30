import { useLayoutEffect, useRef, type RefObject } from "react";

const STORAGE_PREFIX = "ysocial:following-position:";
const TOP_TOLERANCE = 8;
const SAVE_DELAY_MS = 120;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type FollowingPosition = { id: string; offset: number; head: string | null };

export function readFollowingPosition(viewerId: string | null): FollowingPosition | null {
  if (!viewerId) return null;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + viewerId);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "id" in value &&
      "offset" in value &&
      typeof value.id === "string" &&
      typeof value.offset === "number" &&
      Number.isFinite(value.offset) &&
      ID_PATTERN.test(value.id)
    ) {
      const head = "head" in value && typeof value.head === "string" && ID_PATTERN.test(value.head) ? value.head : null;
      return { id: value.id, offset: value.offset, head };
    }
  } catch {
    return null;
  }
  return null;
}

export function writeFollowingPosition(
  viewerId: string | null,
  position: FollowingPosition | null,
) {
  if (!viewerId) return;
  try {
    if (position) localStorage.setItem(STORAGE_PREFIX + viewerId, JSON.stringify(position));
    else localStorage.removeItem(STORAGE_PREFIX + viewerId);
  } catch {
    return;
  }
}

export function useFollowingPositionSaver(
  anchor: RefObject<Element | null>,
  viewerId: string | null,
  enabled: boolean,
  seenHead: () => string | null,
) {
  const head = useRef(seenHead);
  useLayoutEffect(() => {
    head.current = seenHead;
  });
  useLayoutEffect(() => {
    const scroller = anchor.current?.closest<HTMLElement>(".content-scroll");
    if (!enabled || !viewerId || !scroller) return;
    let timer: number | undefined;
    const save = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (scroller.scrollTop <= TOP_TOLERANCE) {
        writeFollowingPosition(viewerId, null);
        return;
      }
      const top = scroller.getBoundingClientRect().top;
      for (const element of scroller.querySelectorAll<HTMLElement>("[data-feed-post]")) {
        const rect = element.getBoundingClientRect();
        if (rect.bottom > top + 1 && element.dataset.feedPost) {
          writeFollowingPosition(viewerId, {
            id: element.dataset.feedPost,
            offset: Math.round(rect.top - top),
            head: head.current(),
          });
          return;
        }
      }
    };
    const onScroll = () => {
      timer ??= window.setTimeout(save, SAVE_DELAY_MS);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
      if (timer !== undefined) save();
    };
  }, [anchor, viewerId, enabled]);
}

export function scrollToFeedPost(scroller: HTMLElement, id: string, offset: number) {
  const element = scroller.querySelector<HTMLElement>(`[data-feed-post="${CSS.escape(id)}"]`);
  if (!element) return false;
  scroller.scrollTop +=
    element.getBoundingClientRect().top - scroller.getBoundingClientRect().top - offset;
  return true;
}
