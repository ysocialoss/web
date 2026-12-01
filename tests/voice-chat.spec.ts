import { createHmac } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Runs against a real LiveKit SFU: `docker compose up livekit` (keys from ../livekit.yaml).
const LIVEKIT_URL = process.env.LIVEKIT_URL ?? "ws://127.0.0.1:7880";
const LIVEKIT_KEY = process.env.LIVEKIT_API_KEY ?? "devkey";
const LIVEKIT_SECRET = process.env.LIVEKIT_API_SECRET ?? "devsecret-change-me-devsecret-change-me";

const host = { id: "11111111-1111-4111-8111-111111111111", handle: "vc_host", displayName: "Host", avatarUrl: null };
const guest = { id: "22222222-2222-4222-8222-222222222222", handle: "vc_guest", displayName: "Guest", avatarUrl: null };
const postId = "00000000-0000-4000-8000-0000000000c1";

function liveKitToken(identity: string, name: string, room: string) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    iss: LIVEKIT_KEY, sub: identity, name, nbf: now - 10, exp: now + 600,
    metadata: JSON.stringify({ handle: name.toLowerCase() }),
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false },
  })}`;
  return `${body}.${createHmac("sha256", LIVEKIT_SECRET).update(body).digest("base64url")}`;
}

const post = {
  id: postId,
  content: "Friday hangout",
  author: host,
  parentId: null,
  topics: [],
  createdAt: new Date().toISOString(),
  editedAt: null,
  editExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  likes: 0,
  liked: false,
  replies: 0,
  reposts: 0,
  reposted: false,
  voiceChat: { audience: "friends", hostId: host.id, participantCount: 0, startedAt: new Date().toISOString(), endedAt: null },
};

async function openAs(browser: Browser, user: typeof host) {
  const context = await browser.newContext({ permissions: ["microphone"] });
  const page = await context.newPage();
  const tokens: string[] = [];
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        user: { ...user, bannerUrl: null, bannerCrop: null },
        avatarUrl: null,
        suggestedHandle: user.handle,
      },
    }),
  );
  await page.route("**/api/posts", (route) =>
    route.fulfill({ json: { posts: [post], repostedBy: {}, nextCursor: null, serverNow: new Date().toISOString() } }),
  );
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: user.id, posts: [post], hiddenIds: [] } }),
  );
  await page.route(`**/api/voice-chats/${postId}/token`, (route) => {
    tokens.push(user.id);
    return route.fulfill({
      json: { url: LIVEKIT_URL, token: liveKitToken(user.id, user.displayName, postId), expiresAt: new Date(Date.now() + 600_000).toISOString() },
    });
  });
  await page.goto("/");
  return { page, context, tokens };
}

const bar = (page: Page) => page.locator("[data-voice-chat-bar]");
const border = (page: Page) => page.locator("[data-voice-chat-border]");

test.beforeAll(async () => {
  const reachable = await fetch(LIVEKIT_URL.replace(/^ws/, "http")).then(() => true, () => false);
  test.skip(!reachable, "LiveKit is not running (docker compose up livekit)");
});

test("voice chats connect, survive navigation and hidden tabs, and show who is in", async ({ browser }) => {
  test.setTimeout(90_000);
  const a = await openAs(browser, host);
  const b = await openAs(browser, guest);
  try {
    await a.page.locator("[data-post-voice-chat]").getByRole("button", { name: "Join" }).click();
    await expect(border(a.page)).toHaveAttribute("data-voice-chat-border", "live", { timeout: 20_000 });
    await expect(bar(a.page)).toHaveAttribute("data-people", "1");

    await b.page.locator("[data-post-voice-chat]").getByRole("button", { name: "Join" }).click();
    await expect(border(b.page)).toHaveAttribute("data-voice-chat-border", "live", { timeout: 20_000 });
    await expect(bar(a.page)).toHaveAttribute("data-people", "2", { timeout: 15_000 });
    await expect(bar(b.page)).toHaveAttribute("data-people", "2");

    // Switching pages inside the app keeps the same connection: no second token.
    await a.page.getByRole("link", { name: /notifications/i }).first().click();
    await expect(a.page).toHaveURL(/\/notifications/);
    await a.page.goBack();
    await a.page.locator(`a[href="/posts/${postId}"]`).first().click();
    await expect(border(a.page)).toHaveAttribute("data-voice-chat-border", "live");
    await expect(bar(a.page)).toHaveAttribute("data-people", "2");
    expect(a.tokens).toHaveLength(1);

    // A hidden tab stays in the chat.
    await a.page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await a.page.waitForTimeout(3000);
    await expect(border(a.page)).toHaveAttribute("data-voice-chat-border", "live");
    await expect(bar(b.page)).toHaveAttribute("data-people", "2");

    // Audio actually flows: the guest receives the host's track in a playing <audio>.
    await expect.poll(() =>
      b.page.evaluate(() => {
        const audio = document.querySelector<HTMLAudioElement>("[data-voice-chat-audio] audio");
        return Boolean(audio && audio.srcObject && !audio.paused);
      }), { timeout: 15_000 }).toBe(true);

    // Muting shows up for the other side.
    await bar(b.page).getByRole("button", { name: "Show people in the voice chat" }).click();
    await bar(a.page).getByRole("button", { name: "Mute" }).click();
    await expect(bar(b.page).getByLabel("Muted")).toHaveCount(1, { timeout: 10_000 });
    await bar(a.page).getByRole("button", { name: "Unmute" }).click();
    await expect(bar(b.page).getByLabel("Muted")).toHaveCount(0, { timeout: 10_000 });

    // Leaving removes the border and updates the others.
    await bar(b.page).getByRole("button", { name: "Leave voice chat" }).click();
    await expect(border(b.page)).toHaveAttribute("data-voice-chat-border", "idle");
    await expect(bar(b.page)).toHaveCount(0);
    await expect(bar(a.page)).toHaveAttribute("data-people", "1", { timeout: 15_000 });
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
