import { expect, test, type Page } from "@playwright/test";

const viewer = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "translate_viewer",
  displayName: "Translate viewer",
  avatarUrl: null,
  bannerUrl: null,
  bannerCrop: null,
};
const author = {
  id: "77777777-7777-4777-8777-777777777777",
  handle: "gast_autor",
  displayName: "Gast Autor",
  avatarUrl: null,
};

function post(id: string, content: string, by: typeof author) {
  return {
    id,
    content,
    author: by,
    parentId: null,
    topics: ["context"],
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 5)).toISOString(),
    editedAt: null,
    editExpiresAt: new Date(Date.UTC(2026, 0, 1, 2)).toISOString(),
    likes: 0,
    liked: false,
    replies: 0,
    reposts: 0,
    reposted: false,
  };
}

const german = post("00000000-0000-4000-8000-000000000001", "Guten Morgen zusammen, heute wird ein schöner Tag.", author);
const own = post("00000000-0000-4000-8000-000000000002", "Meine eigene Nachricht", { ...viewer, avatarUrl: null });

async function setup(page: Page, translation: boolean) {
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        pendingApproval: false,
        translation,
        user: viewer,
        avatarUrl: null,
        suggestedHandle: viewer.handle,
      },
    }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts?*", (route) =>
    route.fulfill({ json: { posts: [german, own], nextCursor: null, serverNow: new Date().toISOString() } }),
  );
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: viewer.id, posts: [] } }),
  );
}

test("a post in another language can be translated and shown in the original again", async ({ page }) => {
  await setup(page, true);
  const requests: unknown[] = [];
  await page.route(`**/api/posts/${german.id}/translate`, (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        text: "Good morning everyone, today will be a beautiful day.",
        source: "de",
        target: "en",
        translated: true,
      },
    });
  });
  await page.goto("/topics/context");
  const card = page.locator("article").filter({ hasText: author.displayName });
  await card.getByRole("button", { name: "Post options" }).click();
  await page.screenshot({ path: "/tmp/ysocial-review/12-translation/menu-translate.png" });
  await page.getByRole("menuitem", { name: "Translate" }).click();

  await expect(card.getByText("Good morning everyone, today will be a beautiful day.")).toBeVisible();
  await expect(card.getByText(/Translated from German/)).toBeVisible();
  expect(requests).toEqual([{ target: "en" }]);
  await page.screenshot({ path: "/tmp/ysocial-review/12-translation/translated.png" });

  await card.getByRole("button", { name: "Show original" }).click();
  await expect(card.getByText(german.content)).toBeVisible();

  await card.getByRole("button", { name: "Post options" }).click();
  await page.getByRole("menuitem", { name: "Translate" }).click();
  await expect(card.getByText("Good morning everyone, today will be a beautiful day.")).toBeVisible();
  expect(requests).toHaveLength(1);
});

test("translation failures say so and leave the post as it was", async ({ page }) => {
  await setup(page, true);
  await page.route(`**/api/posts/${german.id}/translate`, (route) =>
    route.fulfill({ status: 429, json: { error: "translate_limit" } }),
  );
  await page.goto("/topics/context");
  const card = page.locator("article").filter({ hasText: author.displayName });
  await card.getByRole("button", { name: "Post options" }).click();
  await page.getByRole("menuitem", { name: "Translate" }).click();
  await expect(card.getByText(/translated a lot recently/)).toBeVisible();
  await expect(card.getByText(german.content)).toBeVisible();
  await page.screenshot({ path: "/tmp/ysocial-review/12-translation/error.png" });
});

test("your own posts can be translated from their menu too", async ({ page }) => {
  await setup(page, true);
  await page.goto("/topics/context");
  const card = page.locator("article").filter({ hasText: own.content });
  await card.getByRole("button", { name: "Post options" }).click();
  await expect(page.getByRole("menuitem", { name: "Translate" })).toBeVisible();
});

test("the translate action is hidden when the server has no translation service", async ({ page }) => {
  await setup(page, false);
  await page.goto("/topics/context");
  const card = page.locator("article").filter({ hasText: author.displayName });
  await card.getByRole("button", { name: "Post options" }).click();
  await expect(page.getByRole("menuitem", { name: "Save post" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Translate" })).toHaveCount(0);
});
