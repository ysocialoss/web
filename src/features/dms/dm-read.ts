import { useEffect, useRef, type RefObject } from "react";

type Acknowledge = (ids: string[], signal: AbortSignal) => Promise<unknown>;

export function useVisibleMessageReads(list: RefObject<HTMLOListElement | null>, read: Acknowledge, held: ReadonlySet<string>, ready: boolean) {
  const acknowledged = useRef(new Set<string>());
  const pending = useRef(new Set<string>());

  useEffect(() => {
    if (!ready || !list.current || typeof IntersectionObserver === "undefined") return;
    const element = list.current;
    const controller = new AbortController();
    const seen = acknowledged.current;
    const queued = pending.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;

    function schedule(delay = 150) {
      if (!busy && !timer && queued.size && !document.hidden) timer = setTimeout(flush, delay);
    }

    async function flush() {
      timer = undefined;
      if (document.hidden || controller.signal.aborted || !queued.size) return;
      const batch = [...queued].slice(0, 40);
      let delay = 150;
      busy = true;
      try {
        await read(batch, controller.signal);
        if (controller.signal.aborted) return;
        for (const id of batch) {
          queued.delete(id);
          seen.add(id);
        }
        for (const row of observed) {
          if (seen.has(row.getAttribute("data-readable-message") ?? "")) {
            observer.unobserve(row);
            observed.delete(row);
          }
        }
      } catch {
        delay = 5000;
      } finally {
        busy = false;
        if (!controller.signal.aborted) schedule(delay);
      }
    }

    const observer = new IntersectionObserver((entries) => {
      if (document.hidden) return;
      for (const { isIntersecting, target } of entries) {
        const id = target.getAttribute("data-readable-message");
        if (isIntersecting && id && !seen.has(id) && !held.has(id)) queued.add(id);
      }
      schedule();
    });
    const observed = new Set<Element>();
    function update(row: Node) {
      if (!(row instanceof Element)) return;
      const id = row.getAttribute("data-readable-message");
      if (row.parentElement === element && id && !seen.has(id) && !document.hidden) {
        if (!observed.has(row)) {
          observer.observe(row);
          observed.add(row);
        }
      } else if (observed.delete(row)) {
        observer.unobserve(row);
      }
    }
    function observeVisible() {
      observer.disconnect();
      observed.clear();
      if (document.hidden) return;
      for (const row of element.children) update(row);
      schedule();
    }

    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") update(record.target);
        else if (record.target === element) {
          record.addedNodes.forEach(update);
          record.removedNodes.forEach(update);
        }
      }
    });
    mutations.observe(element, { childList: true, subtree: true, attributeFilter: ["data-readable-message"] });
    observeVisible();
    document.addEventListener("visibilitychange", observeVisible);
    return () => {
      controller.abort();
      clearTimeout(timer);
      observer.disconnect();
      mutations.disconnect();
      document.removeEventListener("visibilitychange", observeVisible);
    };
  }, [list, read, held, ready]);
}

const VIEWED_RATIO = 0.5;
const BOTTOM_SLACK = 64;
const POLL_MS = 300;
const BATCH = 40;

export function useHeldReads(
  list: RefObject<HTMLOListElement | null>,
  scroller: HTMLElement,
  held: Set<string>,
  commit: (ids: string[]) => Promise<unknown>,
) {
  useEffect(() => {
    if (!held.size) return;
    const viewed = new Set<string>();
    let busy = false;
    const release = async (ids: string[]) => {
      for (let index = 0; index < ids.length; index += BATCH) {
        const batch = ids.slice(index, index + BATCH);
        try {
          await commit(batch);
          for (const id of batch) {
            held.delete(id);
            viewed.delete(id);
          }
        } catch {
          return;
        }
      }
    };
    const check = async () => {
      const element = list.current;
      if (busy || !element || document.hidden || !held.size) return;
      const frame = scroller.getBoundingClientRect();
      for (const row of element.children) {
        const id = row.getAttribute("data-readable-message");
        if (!id || !held.has(id)) continue;
        const box = row.getBoundingClientRect();
        const shown = Math.min(box.bottom, frame.bottom) - Math.max(box.top, frame.top);
        if (box.height > 0 && shown / box.height >= VIEWED_RATIO) viewed.add(id);
      }
      if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < BOTTOM_SLACK) {
        busy = true;
        await release([...held]);
        busy = false;
      }
    };
    const timer = setInterval(() => void check(), POLL_MS);
    return () => {
      clearInterval(timer);
      const leaving = [...viewed].filter((id) => held.has(id));
      if (leaving.length) void release(leaving);
    };
  }, [list, scroller, held, commit]);
}
