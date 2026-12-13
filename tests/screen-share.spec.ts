import { createHmac, randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

const LIVEKIT_URL = process.env.LIVEKIT_URL ?? "ws://127.0.0.1:7880";
const LIVEKIT_KEY = process.env.LIVEKIT_API_KEY ?? "devkey";
const LIVEKIT_SECRET = process.env.LIVEKIT_API_SECRET ?? "devsecret-change-me-devsecret-change-me";

const host = { id: "44444444-4444-4444-8444-444444444444", handle: "ss_host", displayName: "Streamer", avatarUrl: null };
const guest = { id: "55555555-5555-4555-8555-555555555555", handle: "ss_guest", displayName: "Viewer", avatarUrl: null };
const postId = `00000000-0000-4000-8000-${randomBytes(6).toString("hex")}`;

test.use({
  actionTimeout: 15_000,
  viewport: { width: 1280, height: 800 },
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--auto-select-desktop-capture-source=Entire screen",
    ],
  },
});

function jwt(claims: object) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ iss: LIVEKIT_KEY, nbf: now - 10, exp: now + 600, ...claims })}`;
  return `${body}.${createHmac("sha256", LIVEKIT_SECRET).update(body).digest("base64url")}`;
}

const roomToken = (identity: string, name: string) =>
  jwt({
    sub: identity,
    name,
    metadata: JSON.stringify({ handle: name.toLowerCase() }),
    video: {
      room: postId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
      canPublishSources: ["microphone", "screen_share", "screen_share_audio"],
    },
  });

async function setAttributes(identity: string, attributes: Record<string, string>) {
  const response = await fetch(`${LIVEKIT_URL.replace(/^ws/, "http")}/twirp/livekit.RoomService/UpdateParticipant`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt({ video: { room: postId, roomAdmin: true } })}`, "Content-Type": "application/json" },
    body: JSON.stringify({ room: postId, identity, attributes }),
  });
  if (!response.ok) throw new Error(`UpdateParticipant failed: ${response.status}`);
}

const post = {
  id: postId,
  content: "Screen share night",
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
  const watching: string[][] = [];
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
  await page.route("**/api/posts/states?*", (route) => route.fulfill({ json: { viewerId: user.id, posts: [post], hiddenIds: [] } }));
  await page.route(`**/api/voice-chats/${postId}/token`, (route) =>
    route.fulfill({
      json: { url: LIVEKIT_URL, token: roomToken(user.id, user.displayName), expiresAt: new Date(Date.now() + 600_000).toISOString() },
    }),
  );
  await page.route(`**/api/voice-chats/${postId}/watching`, async (route) => {
    const ids = (route.request().postDataJSON() as { watching: string[] }).watching;
    watching.push(ids);
    await setAttributes(user.id, { watching: ids.filter((id) => id !== user.id).join(",") });
    await route.fulfill({ status: 204, body: "" });
  });
  await page.goto("/");
  return { page, context, watching };
}

const bar = (page: Page) => page.locator("[data-voice-chat-bar]");
const fullscreen = (page: Page) => page.locator("[data-voice-chat-fullscreen]");
const stage = (page: Page) => fullscreen(page).locator("[data-call-stage]");
const streamTile = (page: Page) => fullscreen(page).locator(`[data-call-tile="stream:${host.id}"]`);
const videoFilter = (page: Page) =>
  page.evaluate((id) => {
    const video = document.querySelector<HTMLVideoElement>(`[data-stream-video="${id}"]`);
    return video ? getComputedStyle(video).filter : null;
  }, host.id);
const videoWidth = (page: Page) =>
  page.evaluate((id) => document.querySelector<HTMLVideoElement>(`[data-stream-video="${id}"]`)?.videoWidth ?? 0, host.id);

async function join(page: Page) {
  await page.locator("[data-post-voice-chat]").getByRole("button", { name: "Join" }).click();
  await expect(bar(page)).toHaveAttribute("data-voice-chat-bar", "live", { timeout: 20_000 });
  await bar(page).getByRole("button", { name: "Open voice chat full screen" }).click();
  await expect(fullscreen(page)).toBeVisible();
}

test.beforeAll(async () => {
  const reachable = await fetch(LIVEKIT_URL.replace(/^ws/, "http")).then(() => true, () => false);
  test.skip(!reachable, "LiveKit is not running");
});

test("people share a screen, watch it in tiles, see viewers and go full screen", async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await openAs(browser, host);
  const b = await openAs(browser, guest);
  try {
    await join(a.page);
    await join(b.page);
    await expect(fullscreen(a.page).locator("[data-voice-chat-tile]")).toHaveCount(2, { timeout: 15_000 });
    await expect(stage(a.page)).toHaveCount(0);

    await fullscreen(a.page).getByRole("button", { name: "Share your screen" }).click();
    const dialog = a.page.getByTestId("go-live-dialog");
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText("Everyone in the call")).toHaveCount(0);
    await expect(dialog.getByText("This source has no sound")).toHaveCount(0);
    await dialog.locator('[data-quality="1080p30"]').click();
    await expect(dialog.locator('[data-quality="1080p30"]')).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Go Live" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(fullscreen(a.page).getByRole("button", { name: "Stop streaming" })).toHaveAttribute("aria-pressed", "true");

    await expect(stage(a.page)).toHaveAttribute("data-call-stage", "grid", { timeout: 15_000 });
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "grid", { timeout: 15_000 });
    await expect(fullscreen(b.page).locator("[data-call-tile]")).toHaveCount(3);
    await expect(streamTile(b.page)).toContainText("LIVE");
    await expect(streamTile(b.page).getByRole("button", { name: "Watch Stream" })).toBeVisible();

    await expect.poll(() => videoWidth(b.page), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(await videoWidth(b.page)).toBeLessThanOrEqual(640);
    await expect.poll(() => videoFilter(b.page)).toMatch(/blur\(.+brightness\(0\.5\)/);

    await streamTile(b.page).getByRole("button", { name: "Watch Stream" }).click();
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "focus");
    await expect.poll(() => b.watching.at(-1), { timeout: 10_000 }).toEqual([host.id]);
    await expect.poll(() => videoFilter(b.page)).toBe("none");
    await expect.poll(() => videoWidth(b.page), { timeout: 30_000 }).toBeGreaterThan(640);

    const own = streamTile(a.page);
    await own.hover();
    const viewers = own.locator("[data-stream-viewers]");
    await expect(viewers).toHaveAttribute("data-stream-viewers", "1", { timeout: 15_000 });
    await viewers.click();
    await expect(a.page.locator(`[data-stream-viewer="${guest.id}"]`)).toContainText("Viewer");
    await a.page.keyboard.press("Escape");

    await streamTile(b.page).click({ position: { x: 20, y: 20 } });
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "grid");
    await streamTile(b.page).click({ position: { x: 20, y: 20 } });
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "focus");

    await streamTile(b.page).hover();
    await streamTile(b.page).locator(`[data-stream-fullscreen="${host.id}"]`).click();
    await expect.poll(() => b.page.evaluate(() => document.fullscreenElement?.getAttribute("data-call-tile") ?? null)).toBe(`stream:${host.id}`);
    await b.page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => b.page.evaluate(() => document.fullscreenElement)).toBeNull();

    const video = streamTile(b.page).locator("[data-stream-video]");
    const box = (await video.boundingBox())!;
    await b.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await b.page.mouse.wheel(0, -400);
    const reset = streamTile(b.page).locator("[data-stream-zoom]");
    await expect(reset).toBeVisible();
    expect(Number(await reset.getAttribute("data-stream-zoom"))).toBeGreaterThan(100);
    await b.page.mouse.wheel(0, 4000);
    await expect(reset).toHaveCount(0);

    await streamTile(b.page).click({ button: "right", position: { x: 30, y: 30 } });
    const menu = b.page.locator("[data-slot=popover-content]");
    await expect(menu).toContainText(`${host.displayName}'s stream`);
    await menu.locator("[data-stream-mute]").click();
    await expect.poll(() => b.page.evaluate(() => localStorage.getItem("ysocial:stream-volume"))).toContain('"muted":true');
    await menu.locator("[data-stream-mute]").click();
    await expect.poll(() => b.page.evaluate(() => localStorage.getItem("ysocial:stream-volume"))).toContain('"muted":false');
    await b.page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    await streamTile(b.page).hover();
    await streamTile(b.page).locator(`[data-tile-menu="stream:${host.id}"]`).click();
    await expect(menu).toContainText("Stop watching");
    await menu.locator(`[data-stop-watching="${host.id}"]`).click();
    await expect.poll(() => b.watching.at(-1), { timeout: 10_000 }).toEqual([]);
    await expect(viewers).toHaveAttribute("data-stream-viewers", "0", { timeout: 15_000 });
    await expect(streamTile(b.page).getByRole("button", { name: "Watch Stream" })).toBeVisible();
    await expect.poll(() => videoFilter(b.page)).toMatch(/blur/);

    await streamTile(b.page).click({ position: { x: 20, y: 20 } });
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "grid");
    expect(b.watching.at(-1)).toEqual([]);
    await streamTile(b.page).click({ position: { x: 20, y: 20 } });
    await expect(stage(b.page)).toHaveAttribute("data-call-stage", "focus");
    await expect.poll(() => b.watching.at(-1), { timeout: 10_000 }).toEqual([host.id]);
    await expect(viewers).toHaveAttribute("data-stream-viewers", "1", { timeout: 15_000 });
    await expect.poll(() => videoFilter(b.page)).toBe("none");

    await fullscreen(a.page).getByRole("button", { name: "Stop streaming" }).click();
    await expect(stage(b.page)).toHaveCount(0, { timeout: 15_000 });
    await expect(stage(a.page)).toHaveCount(0);
    await expect(fullscreen(b.page).locator("[data-voice-chat-tile]")).toHaveCount(2);
  } finally {
    await a.context.close();
    await b.context.close();
  }
});
