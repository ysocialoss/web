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
