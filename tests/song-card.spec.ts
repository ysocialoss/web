import { expect, test, type Locator, type Page } from "@playwright/test";

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "song_tester",
  displayName: "Song tester",
  avatarUrl: null,
};
const cover = "a".repeat(32);
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function silence(seconds: number) {
  const rate = 8000;
  const samples = rate * seconds;
  const wav = Buffer.alloc(44 + samples, 0x80);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

const track = (id: number) => ({
  id,
  title: `Track ${id}`,
  artist: `Artist ${id}`,
  album: "Album",
  coverMd5: cover,
  duration: 200,
  explicit: id === 2,
  hasPreview: true,
});

const song = (id: number, links: Record<string, string>, linksResolved = false) => ({
  ...track(id),
  deezerUrl: `https://www.deezer.com/track/${id}`,
  links: { deezer: `https://www.deezer.com/track/${id}`, ...links },
  linksResolved,
});

const everyProvider = Object.fromEntries(
  [
    "spotify", "appleMusic", "soundcloud", "qobuz", "tidal", "youtubeMusic", "amazonMusic",
    "youtube", "pandora", "napster", "audiomack",
  ].map((id) => [id, `https://${id.toLowerCase()}.example/track/1`]),
);

function post(id: string, content: string, withSong: ReturnType<typeof song> | null) {
  return {
    id,
    content,
    song: withSong,
    author,
    parentId: null,
    createdAt: new Date().toISOString(),
    editedAt: null,
    editExpiresAt: new Date().toISOString(),
    likes: 0,
    liked: false,
    replies: 0,
    reposts: 0,
    reposted: false,
  };
}

const providerIds = (card: Locator) =>
  card.locator("[data-provider]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-provider")));

const savedDraft = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  content: "saved earlier",
  gif: null,
  poll: null,
  song: song(1, {}),
  imageIds: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
};

async function setup(page: Page, options: { feed?: unknown[]; selected?: ReturnType<typeof song>; drafts?: unknown[] } = {}) {
  const requests = { searches: [] as string[], selected: [] as number[], published: [] as unknown[], drafts: [] as unknown[] };
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        user: { ...author, bannerUrl: null, bannerCrop: null },
        avatarUrl: null,
        suggestedHandle: author.handle,
      },
    }),
  );
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("topics")) return route.fulfill({ json: { topics: [] } });
    if (path.includes("notifications"))
      return route.fulfill({ json: { notifications: [], unreadCount: 0, nextCursor: null } });
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/songs/search**", (route) => {
    const url = new URL(route.request().url());
    const index = Number(url.searchParams.get("index") ?? 0);
    requests.searches.push(`${url.searchParams.get("q") ?? ""}@${index}`);
    const first = index === 0;
    return route.fulfill({
      json: {
        items: first ? [track(1), track(2), track(3)] : [track(4), track(5)],
        nextIndex: first ? 3 : null,
      },
    });
  });
  await page.route("**/api/songs/*/select", (route) => {
    const id = Number(new URL(route.request().url()).pathname.split("/")[3]);
    requests.selected.push(id);
    return route.fulfill({ json: { song: options.selected ?? song(id, {}) } });
  });
  await page.route("**/api/songs/covers/**", (route) => route.fulfill({ contentType: "image/png", body: pixel }));
  await page.route("**/api/songs/*/preview", (route) =>
    route.fulfill({ contentType: "audio/wav", body: silence(3), headers: { "Accept-Ranges": "bytes" } }),
  );
  await page.route("**/api/drafts", (route) => {
    if (route.request().method() === "POST") {
      requests.drafts.push(route.request().postDataJSON());
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: { drafts: options.drafts ?? [] } });
  });
  await page.route("**/api/posts", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      requests.published.push(body);
      return route.fulfill({
        json: {
          post: post(body.clientId, body.content, options.selected ?? song(body.songId, {})),
          serverNow: new Date().toISOString(),
        },
      });
    }
    return route.fulfill({
      json: { posts: options.feed ?? [], nextCursor: null, serverNow: new Date().toISOString() },
    });
  });
  await page.goto("/");
  return requests;
}

async function pick(page: Page, title: string) {
  await page.getByRole("button", { name: "Add song" }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
}

test("the song button sits right of the other attachments and left of drafts", async ({ page }) => {
  await setup(page, { drafts: [savedDraft] });
  const composer = page.getByRole("form", { name: "Post composer" });
  const left = async (name: string | RegExp) => {
    const box = await composer.getByRole("button", { name }).first().boundingBox();
    expect(box, String(name)).not.toBeNull();
    return box!.x;
  };
  const xs = [await left("Add poll"), await left("Add GIF"), await left("Add song"), await left(/Drafts/)];
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(new Set(xs).size).toBe(4);
});

test("the picker lists the chart, searches, loads more on scroll and selects into a card", async ({ page }) => {
  const requests = await setup(page);
  await page.getByRole("button", { name: "Add song" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Track 1/ })).toBeVisible();
  await expect(dialog.getByText("Artist 1")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(dialog.getByLabel("Explicit")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: /Track 5/ })).toBeAttached();
  expect(requests.searches).toContain("@3");

  await dialog.getByRole("searchbox", { name: "Search songs" }).fill("daft");
  await expect.poll(() => requests.searches.some((entry) => entry.startsWith("daft@0"))).toBe(true);

  await dialog.getByRole("button", { name: /Track 2/ }).click();
  await expect(dialog).toHaveCount(0);
  expect(requests.selected).toEqual([2]);
  const card = page.getByTestId("song-card");
  await expect(card).toContainText("Track 2");
  await expect(card).toContainText("Artist 2");

  await page.getByRole("button", { name: "Remove song" }).click();
  await expect(card).toHaveCount(0);
});

test("a song alone is enough to post and the published post shows the same card", async ({ page }) => {
  const requests = await setup(page);
  await pick(page, "Track 1");
  await page.getByRole("button", { name: "Publish post" }).click();
  await expect.poll(() => requests.published.length).toBe(1);
  expect(requests.published[0]).toMatchObject({ songId: 1, content: "" });
  const card = page.getByTestId("song-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Track 1");
});

test("text posts together with a song", async ({ page }) => {
  const requests = await setup(page);
  await pick(page, "Track 3");
  await page.getByRole("textbox").first().fill("what a tune");
  await page.getByRole("button", { name: "Publish post" }).click();
  await expect.poll(() => requests.published.length).toBe(1);
  expect(requests.published[0]).toMatchObject({ songId: 3, content: "what a tune" });
});

test("a song can be saved in a draft", async ({ page }) => {
  const requests = await setup(page);
  await pick(page, "Track 1");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => requests.drafts.length).toBe(1);
  expect(requests.drafts[0]).toMatchObject({ songId: 1 });
});

test("services without a known link are locked until the links resolve", async ({ page }) => {
  await setup(page, { feed: [post("p1", "unresolved", song(1, {}))] });
  const card = page.getByTestId("song-card");
  await expect(card.locator("[data-provider]").first()).toBeVisible();
  await expect.poll(async () => (await providerIds(card)).slice(0, 5)).toEqual(["spotify", "appleMusic", "soundcloud", "qobuz", "deezer"]);
  const deezer = card.locator("a[data-provider=deezer]");
  await expect(deezer).toHaveAttribute("href", "https://www.deezer.com/track/1");
  await expect(deezer).toHaveAttribute("target", "_blank");
  const locked = card.locator("[data-locked]");
  await expect(locked.first()).toBeVisible();
  await locked.first().hover();
  await expect(page.locator("[data-slot=tooltip-content]", { hasText: "Soon" })).toBeVisible();
  const popup = page.waitForEvent("popup", { timeout: 500 }).then(() => true, () => false);
  await locked.first().click({ force: true });
  expect(await popup).toBe(false);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("every service Songlink supports gets a slot, with the rest in the menu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, { feed: [post("p6", "unresolved", song(1, {}))] });
  const card = page.getByTestId("song-card");
  await expect(card.locator("[data-provider]").first()).toBeVisible();
  const visible = await providerIds(card);
  await card.getByRole("button", { name: /more services/ }).click();
  const menuItems = page.getByRole("menu").locator("[data-provider]");
  await expect(menuItems.first()).toBeVisible();
  const hidden = await menuItems.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-provider")));
  const all = [...visible, ...hidden];
  expect(all.slice(0, 5)).toEqual(["spotify", "appleMusic", "soundcloud", "qobuz", "deezer"]);
  expect(all).toEqual(expect.arrayContaining(["tidal", "youtubeMusic", "amazonMusic", "youtube", "pandora", "napster", "yandex", "anghami", "boomplay", "audius", "audiomack", "spinrilla", "itunes", "amazonStore", "googleStore", "google"]));
  expect(new Set(all).size).toBe(all.length);
});

test("the volume button sits left of play, opens a slider and the level persists", async ({ page }) => {
  await setup(page, { feed: [post("p7", "volume", song(1, {}))] });
  const card = page.getByTestId("song-card");
  const volume = card.getByRole("button", { name: "Volume" });
  const play = card.getByRole("button", { name: /Play preview/ });
  const [volumeBox, playBox] = await Promise.all([volume.boundingBox(), play.boundingBox()]);
  expect(volumeBox!.x + volumeBox!.width).toBeLessThanOrEqual(playBox!.x);
  await volume.click();
  const slider = page.getByRole("slider", { name: "Volume" });
  await expect(slider).toBeVisible();
  await slider.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ysocial:voice-volume"))).toBe('{"level":0.03,"muted":false}');
  await page.reload();
  await expect(card.getByRole("button", { name: "Volume" })).toBeVisible();
  await card.getByRole("button", { name: "Volume" }).click();
  await expect(page.getByRole("slider", { name: "Volume" })).toHaveAttribute("aria-valuenow", "3");
});

test("resolved links keep the preferred order and the rest collapse into a menu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page, { feed: [post("p2", "all of them", song(1, everyProvider, true))] });
  const card = page.getByTestId("song-card");
  await expect(card.locator("[data-provider]").first()).toBeVisible();
  const visible = await providerIds(card);
  expect(visible.slice(0, 5)).toEqual(["spotify", "appleMusic", "soundcloud", "qobuz", "deezer"]);
  const more = card.getByRole("button", { name: /more services/ });
  await expect(more).toBeVisible();
  await more.click();
  const menu = page.getByRole("menu");
  const rest = menu.locator("[data-provider]");
  const first = rest.first();
  await expect(first).toBeVisible();
  const link = menu.locator("a[data-provider]").first();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("href", /^https:\/\//);
  const shown = visible.length + (await rest.count());
  expect(shown).toBe(12);
});

test("the preview plays and pauses, and the ring fills while it plays", async ({ page }) => {
  await setup(page, { feed: [post("p3", "listen", song(1, {}))] });
  const card = page.getByTestId("song-card");
  const ring = card.locator("circle").nth(1);
  const offset = async () => Number(await ring.getAttribute("stroke-dashoffset"));
  const full = 2 * Math.PI * 16;
  expect(await offset()).toBeCloseTo(full, 0);
  await card.getByRole("button", { name: /Play preview/ }).click();
  const pause = card.getByRole("button", { name: /Pause preview/ });
  await expect(pause).toBeVisible();
  await expect.poll(offset).toBeLessThan(full - 1);
  await pause.click();
  await expect(card.getByRole("button", { name: /Play preview/ })).toBeVisible();
});

test("only one card plays at a time", async ({ page }) => {
  await setup(page, {
    feed: [post("p4", "first", song(1, {})), post("p5", "second", song(2, {}))],
  });
  const cards = page.getByTestId("song-card");
  await cards.nth(0).getByRole("button", { name: /Play preview/ }).click();
  await expect(cards.nth(0).getByRole("button", { name: /Pause preview/ })).toBeVisible();
  await cards.nth(1).getByRole("button", { name: /Play preview/ }).click();
  await expect(cards.nth(1).getByRole("button", { name: /Pause preview/ })).toBeVisible();
  await expect(cards.nth(0).getByRole("button", { name: /Play preview/ })).toBeVisible();
});
