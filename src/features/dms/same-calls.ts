import type { ChatCall } from "./dm-calls";

export function sameCalls(a: readonly ChatCall[], b: readonly ChatCall[]) {
  return a === b || (a.length === b.length && JSON.stringify(a) === JSON.stringify(b));
}
