import { useEffect, useRef } from "react";
import { shareGroupHistory } from "./dm-backfill";
import type { Context } from "./dm-context";
import type { LocalDevice } from "./dm-crypto";

const shared = new Set<string>();

export function useGroupHistoryShare(device: LocalDevice, context: Context | undefined) {
  const id = context?.id;
  const group = context?.kind === "group";
  const accepted = context?.self.status === "accepted";
  const targets = context && group && accepted
    ? context.people.filter(({ member }) => member.status === "accepted").flatMap(({ directory }) => directory?.active ?? [])
    : [];
  const key = targets.map(({ id: deviceId }) => deviceId).sort().join(",");
  const latest = useRef(targets);
  useEffect(() => {
    latest.current = targets;
  });
  useEffect(() => {
    if (!id || !key) return;
    const controller = new AbortController();
    void (async () => {
      for (const target of latest.current) {
        const marker = `${device.id}:${id}:${target.id}`;
        if (shared.has(marker)) continue;
        if (controller.signal.aborted) return;
        try {
          await shareGroupHistory(device, id, target, { signal: controller.signal });
          shared.add(marker);
        } catch {
          if (controller.signal.aborted) return;
        }
      }
    })();
    return () => controller.abort();
  }, [device, id, key]);
}
