import { expect, test } from "@playwright/test";

test("a post whose send never answers stops looking pending and offers a retry", async ({
  page,
}) => {
  await page.clock.install();
  const author = {
    id: "88888888-8888-4888-8888-888888888888",
    handle: "feed_tester",
    displayName: "Feed tester",
    avatarUrl: null,
  };
  const content = "A post that never gets an answer";
  let attempts = 0;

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
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts", (route) => {
    if (route.request().method() === "POST") {
      attempts++;
      return new Promise(() => {});
    }
    return route.fulfill({
      json: {
        posts: [],
        nextCursor: null,
        serverNow: new Date().toISOString(),
      },
    });
  });

  await page.goto("/");
  await page
    .getByRole("textbox", { name: "What's on your mind?" })
    .fill(content);
  await page.getByRole("button", { name: "Publish post" }).click();
  const card = page.locator("article").filter({ hasText: content });
  await expect(card.getByText("Sending post…")).toBeAttached();
  await expect.poll(() => attempts).toBe(1);

  await page.clock.runFor(30_000);
  await expect.poll(() => attempts).toBeGreaterThan(1);
  await expect(card.getByText("Sending post…")).toBeAttached();

  await page.clock.runFor(91_000);
  await expect(card).toHaveCount(0);
  await expect(page.getByText("Post wasn't sent").first()).toBeAttached();
  await expect(
    page.getByText("The server took too long to answer").first(),
  ).toBeAttached();
  await expect(page.getByText("Retry", { exact: true }).first()).toBeAttached();
});
