import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "scroll_tester",
  displayName: "Scroll tester",
  avatarUrl: null,
};

const id = (index: number) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function post(index: number) {
  const lines = 2 + ((index * 7) % 9);
  const imageId = `11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`;
  const withImage = index % 2 === 0;
  return {
    id: id(index),
    content: Array.from({ length: lines }, (_, line) => `Post ${index} line ${line}`).join("\n"),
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
    imageIds: withImage ? [imageId] : [],
    images: withImage ? [{ id: imageId, width: 600, height: 800, blurhash: null }] : [],
  };
}

const posts = Array.from({ length: 40 }, (_, index) => post(index));

test("going back from a post lands on the same feed post on mobile", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ json: { authenticated: false } }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts", (route) =>
    route.fulfill({ json: { posts, nextCursor: null, serverNow: new Date().toISOString() } }),
  );
  await page.route("**/api/post-images/*", (route) =>
    route.fulfill({ body: pixel, contentType: "image/png" }),
  );
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: null, posts: [] } }),
  );
  await page.route("**/api/posts/*/thread", (route) => {
    const postId = new URL(route.request().url()).pathname.split("/").at(-2);
    return route.fulfill({
      json: {
        post: posts.find((entry) => entry.id === postId),
        ancestors: [],
        replies: [],
        truncated: false,
        serverNow: new Date().toISOString(),
      },
    });
  });

  await page.goto("/");
  const scroller = page.locator(".content-scroll");
  const target = page.locator(`[data-feed-post="${id(24)}"]`);
  await expect(page.locator(`[data-feed-post="${id(39)}"]`)).toBeAttached();
  await scroller.evaluate(async (element, goalId) => {
    const goal = element.querySelector<HTMLElement>(`[data-feed-post="${goalId}"]`)!;
    while (goal.getBoundingClientRect().top - element.getBoundingClientRect().top > 400) {
      element.scrollBy(0, 300);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  }, id(24));
  await page.waitForTimeout(400);
  const offset = () =>
    target.evaluate(
      (element) =>
        element.getBoundingClientRect().top -
        element.closest(".content-scroll")!.getBoundingClientRect().top,
    );
  const before = await offset();

  await target.getByText(/Post 24 line 0/).click();
  await expect(page).toHaveURL(new RegExp(`/posts/${id(24)}$`));
  await expect(page.locator("[data-feed-post]")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(offset).toBeCloseTo(before, 0);
  await page.waitForTimeout(600);
  expect(await offset()).toBeCloseTo(before, 0);
});
