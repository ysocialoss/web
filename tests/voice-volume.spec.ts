import { expect, test } from "@playwright/test";

test("each volume slider has its own channel", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const volume = await import("/src/lib/voice-volume.ts");
    window.localStorage.clear();
    volume.setVoiceVolume("voice", { level: 0.2, muted: false });
    const afterVoice = {
      voice: volume.getVoiceVolume("voice"),
      songs: volume.getVoiceVolume("songs"),
      chat: volume.getVoiceVolume("voice-chat"),
    };
    volume.setVoiceVolume("voice-chat", { level: 0.6, muted: true });
    volume.setVoiceVolume("songs", { level: 0.4, muted: false });
    return {
      afterVoice,
      final: {
        voice: volume.getVoiceVolume("voice"),
        songs: volume.getVoiceVolume("songs"),
        chat: volume.getVoiceVolume("voice-chat"),
      },
      keys: Object.fromEntries(
        ["ysocial:voice-volume", "ysocial:song-volume", "ysocial:voice-chat-volume"].map((key) => [
          key,
          window.localStorage.getItem(key),
        ]),
      ),
    };
  });
  expect(result.afterVoice.voice).toEqual({ level: 0.2, muted: false });
  expect(result.afterVoice.songs).toEqual({ level: 1, muted: false });
  expect(result.afterVoice.chat).toEqual({ level: 1, muted: false });
  expect(result.final.voice).toEqual({ level: 0.2, muted: false });
  expect(result.final.songs).toEqual({ level: 0.4, muted: false });
  expect(result.final.chat).toEqual({ level: 0.6, muted: true });
  expect(result.keys).toEqual({
    "ysocial:voice-volume": '{"level":0.2,"muted":false}',
    "ysocial:song-volume": '{"level":0.4,"muted":false}',
    "ysocial:voice-chat-volume": '{"level":0.6,"muted":true}',
  });
});
