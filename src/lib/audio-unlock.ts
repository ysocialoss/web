type GestureTarget = Pick<EventTarget, "addEventListener" | "removeEventListener">;

const GESTURES = ["pointerup", "touchend", "keydown", "click"] as const;

export function unlockAudioOnGesture(audio: () => HTMLAudioElement | null, target: GestureTarget | undefined = typeof document === "undefined" ? undefined : document) {
  if (!target) return () => undefined;
  let done = false;
  const stop = () => {
    for (const name of GESTURES) target.removeEventListener(name, unlock, true);
  };
  const finish = () => {
    done = true;
    stop();
  };
  function unlock() {
    const element = audio();
    if (done || !element) return;
    if (!element.paused) {
      finish();
      return;
    }
    element.muted = true;
    void element
      .play()
      .then(() => {
        finish();
        if (element.muted) {
          element.pause();
          element.currentTime = 0;
        }
      }, () => undefined)
      .finally(() => {
        element.muted = false;
      });
  }
  for (const name of GESTURES) target.addEventListener(name, unlock, true);
  return stop;
}
