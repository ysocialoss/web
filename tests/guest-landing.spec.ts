import { expect, test, type Page } from "@playwright/test";
import { signInForFeed } from "./signed-in";

const post = {
  id: "00000000-0000-4000-8000-000000000001",
  content: "Hello from the feed",
  author: {
    id: "88888888-8888-4888-8888-888888888888",
    handle: "feed_tester",
    displayName: "Feed tester",
    avatarUrl: null,
  },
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

async function servePosts(page: Page) {
  await page.route("**/api/posts", (route) =>
    route.fulfill({ json: { posts: [post], nextCursor: null, serverNow: post.createdAt } }),
  );
}

test("guests get the landing page with the real feed and a sticker login prompt", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ json: { authenticated: false } }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await servePosts(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Say why" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Explore" })).toBeVisible();
  await expect(page.getByText("Hello from the feed")).toBeAttached();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);

  await expect(page.getByRole("link", { name: "Join ysocial" })).toHaveAttribute("href", "/login?from=join");
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/login?from=login");
  await page.getByRole("link", { name: "Get your handle" }).first().click({ force: true });
  await page.waitForURL((url) => url.pathname === "/login" && url.searchParams.get("from") === "join");
  await expect(page.getByRole("heading", { name: "Grab your handle" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Say why" })).toBeVisible();

  await page.locator(".content-scroll").evaluate((scroller) => {
    scroller.style.scrollBehavior = "auto";
    scroller.scrollTop = scroller.clientHeight;
  });
  await page.getByRole("button", { name: "Like post" }).first().click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Show some love" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Make an account to like posts.");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Log in or register" })).toHaveAttribute("href", "/login?from=like");
});

test("signed-in people keep the plain feed", async ({ page }) => {
  await signInForFeed(page);
  await servePosts(page);
  await page.goto("/");

  await expect(page.getByText("Hello from the feed")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Say why" })).toHaveCount(0);
  await expect(page.locator(".gl")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
});

test("the deck tilt stays on the deck and never reaches the feed inside it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/auth/me", (route) => route.fulfill({ json: { authenticated: false } }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await servePosts(page);
  await page.goto("/");
  await expect(page.getByText("Hello from the feed")).toBeAttached();

  const deck = page.locator(".gl-deck");
  const progress = () => page.evaluate(() => {
    const deckElement = document.querySelector<HTMLElement>(".gl-deck")!;
    const article = deckElement.querySelector("article")!;
    return {
      deck: getComputedStyle(deckElement).getPropertyValue("--gl-deck-p").trim(),
      feed: getComputedStyle(article).getPropertyValue("--gl-deck-p").trim(),
      frame: getComputedStyle(deckElement.querySelector(".gl-deck-frame")!).getPropertyValue("--gl-deck-p").trim(),
    };
  });
  await expect(deck).not.toHaveCSS("transform", "none");

  await page.locator(".content-scroll").evaluate((scroller) => {
    scroller.style.scrollBehavior = "auto";
    scroller.scrollTop = scroller.clientHeight * 0.35;
  });
  await expect.poll(async () => (await progress()).deck).toBe("0.5");
  expect(await progress()).toEqual({ deck: "0.5", feed: "0", frame: "0.5" });

  await page.locator(".content-scroll").evaluate((scroller) => {
    scroller.scrollTop = scroller.clientHeight;
  });
  await expect(deck).toHaveAttribute("data-flat", "");
  await expect(deck).toHaveCSS("transform", "none");
});

test("voice waves only animate while they are on screen", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 850 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.route("**/auth/me", (route) => route.fulfill({ json: { authenticated: false } }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts", (route) =>
    route.fulfill({ json: { posts: Array.from({ length: 12 }, (_, index) => ({ ...post, id: `00000000-0000-4000-8000-0000000000${10 + index}` })), nextCursor: null, serverNow: post.createdAt } }),
  );
  await page.goto("/");
  await expect(page.locator(".gl-hero .gl-wave-speaking i").first()).toHaveCSS("animation-play-state", "running");
  const inlineWave = page.locator(".gl-inline .gl-wave-speaking").first();
  await expect(inlineWave).toBeAttached();
  await expect(inlineWave.locator("i").first()).toHaveCSS("animation-play-state", "paused");
  await inlineWave.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await expect(inlineWave.locator("i").first()).toHaveCSS("animation-play-state", "running");
});
