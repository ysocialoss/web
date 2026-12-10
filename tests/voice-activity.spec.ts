import { expect, test } from "@playwright/test";

test("speaking turns on after a short attack and off after a hold", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const activity = await import("/src/lib/voice-activity.ts");
    let state = activity.silent;
    const trace: boolean[] = [];
    const feed = (level: number, now: number) => {
      state = activity.stepActivity(state, level, now);
      trace.push(state.speaking);
    };
    feed(0.002, 0);
    feed(0.05, 40);
    feed(0.05, 80);
    feed(0.002, 120);
    feed(0.002, 200);
    feed(0.002, 400);
    feed(0.002, 500);

    let spike = activity.silent;
    const spikes: boolean[] = [];
    for (const [level, now] of [[0.05, 0], [0.002, 40], [0.05, 80], [0.002, 120]] as const) {
      spike = activity.stepActivity(spike, level, now);
      spikes.push(spike.speaking);
    }

    let quiet = activity.silent;
    for (let index = 0; index < 20; index++) quiet = activity.stepActivity(quiet, 0.004, index * 40);

    const rms = activity.rmsLevel(new Float32Array([0.5, -0.5, 0.5, -0.5]));
    return { trace, spikes, quietSpeaking: quiet.speaking, rms };
  });
  expect(result.trace).toEqual([false, false, true, true, true, false, false]);
  expect(result.spikes).toEqual([false, false, false, false]);
  expect(result.quietSpeaking).toBe(false);
  expect(result.rms).toBeCloseTo(0.5);
});
