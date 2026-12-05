import { expect, test } from "@playwright/test";

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "voice_tester",
  displayName: "Voice tester",
  avatarUrl: null,
};

function sineWave(seconds: number) {
  const rate = 8000;
  const samples = rate * seconds;
  const body = Buffer.alloc(samples * 2);
  for (let index = 0; index < samples; index++)
    body.writeInt16LE(
      Math.round(Math.sin((index / rate) * 2 * Math.PI * 440) * 8000),
      index * 2,
    );
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + body.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(body.length, 40);
  return Buffer.concat([header, body]);
}

test("a playing voice message keeps playing after opening its post", async ({
  page,
}) => {
  const post = {
    id: "00000000-0000-4000-8000-000000000001",
    content: "Listen to this",
    author,
    parentId: null,
    topics: [],
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 5)).toISOString(),
    editedAt: null,
    editExpiresAt: new Date(Date.UTC(2026, 0, 1, 2)).toISOString(),
    likes: 0,
    liked: false,
    replies: 0,
    reposts: 0,
    reposted: false,
    voice: {
      url: "/api/voices/clip.wav",
      durationMs: 30000,
      bytes: 480000,
    },
  };

  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { authenticated: false } }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts", (route) =>
    route.fulfill({
      json: {
        posts: [post],
        nextCursor: null,
        serverNow: new Date().toISOString(),
      },
    }),
  );
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: null, posts: [] } }),
  );
  await page.route(`**/api/posts/${post.id}/thread`, (route) =>
    route.fulfill({
      json: {
        post,
        ancestors: [],
        replies: [],
        truncated: false,
        serverNow: new Date().toISOString(),
      },
    }),
  );
  await page.route("**/api/voices/clip.wav", (route) =>
    route.fulfill({ body: sineWave(30), contentType: "audio/wav" }),
  );

  await page.goto("/");
  const feedCard = page.locator(`#post-${post.id}`);
  await feedCard.getByRole("button", { name: "Play voice message" }).click();
  const audio = page.locator("audio[data-voice-playback]");
  const state = () =>
    audio.evaluate((element: HTMLAudioElement) => ({
      paused: element.paused,
      time: element.currentTime,
    }));
  await expect.poll(async () => (await state()).time).toBeGreaterThan(0.3);

  await feedCard.getByText("Listen to this").click();
  await expect(page).toHaveURL(new RegExp(`/posts/${post.id}$`));
  const before = (await state()).time;
  await expect
    .poll(async () => (await state()).time)
    .toBeGreaterThan(before + 0.3);
  expect((await state()).paused).toBe(false);
  await expect(
    page
      .locator(`#post-${post.id}`)
      .getByRole("button", { name: "Pause voice message" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Search" }).first().click();
  await expect(page).toHaveURL(/\/search/);
  const mini = page.getByRole("region", { name: "Voice message player" });
  await expect(mini).toBeVisible();
  expect((await state()).paused).toBe(false);
  await mini.getByRole("button", { name: "Pause voice message" }).click();
  await expect.poll(async () => (await state()).paused).toBe(true);
  await expect(mini.locator("svg.lucide-mic")).toHaveCount(0);
  await mini.getByRole("button", { name: "Play voice message" }).click();
  await expect.poll(async () => (await state()).paused).toBe(false);
  await audio.evaluate((element: HTMLAudioElement) => element.dispatchEvent(new Event("ended")));
  await expect(mini).toHaveCount(0);
});
