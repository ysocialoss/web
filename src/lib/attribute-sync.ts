export type AttributeSync = { flush: () => Promise<void>; reset: () => void; stop: () => void };

export function createAttributeSync<T>(options: {
  read: () => T;
  send: (value: T) => Promise<unknown>;
  initial: T;
  retryable: (error: unknown) => boolean;
  same?: (a: T, b: T) => boolean;
  wait?: (ms: number) => Promise<void>;
  maxAttempts?: number;
}): AttributeSync {
  const same = options.same ?? Object.is;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = options.maxAttempts ?? 8;
  let sent = options.initial;
  let epoch = 0;
  let running = false;
  let stopped = false;

  async function flush() {
    if (running || stopped) return;
    running = true;
    try {
      for (let attempt = 0; attempt < maxAttempts && !stopped; ) {
        const want = options.read();
        if (same(want, sent)) return;
        const at = epoch;
        try {
          await options.send(want);
          if (at === epoch) sent = want;
          attempt = 0;
        } catch (error) {
          if (!options.retryable(error)) return;
          await wait(Math.min(500 * 2 ** attempt++, 8000));
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    flush,
    reset() {
      epoch++;
      sent = options.initial;
      void flush();
    },
    stop() {
      stopped = true;
    },
  };
}
