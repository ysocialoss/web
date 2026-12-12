import { expect, test, type Page } from "@playwright/test";

const user = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "draft_tester",
  displayName: "Draft tester",
  avatarUrl: null,
  bannerUrl: null,
  bannerCrop: null,
};
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const now = Date.now();
const iso = (offset: number) => new Date(now + offset).toISOString();
const imageIds = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
];
const drafts = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    content: "A long draft about the weekend trip.\nSecond line with more detail.",
    gif: null,
    poll: null,
    imageIds,
    createdAt: iso(-86_400_000),
    updatedAt: iso(-3_600_000),
    expiresAt: iso(300 * 86_400_000),
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    content: "Which one should I pick?",
    gif: null,
    poll: { title: "Pick a color", options: ["Red", "Green", "Blue"], anonymous: true },
    imageIds: [],
    createdAt: iso(-2 * 86_400_000),
    updatedAt: iso(-2 * 86_400_000),
    expiresAt: iso(10 * 86_400_000),
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    content: "",
    gif: {
      url: "https://media.example/gif.gif",
      previewUrl: "https://media.example/preview.gif",
      title: "Dancing cat",
      token: "token",
    },
    poll: null,
    imageIds: [],
    createdAt: iso(-3 * 86_400_000),
    updatedAt: iso(-3 * 86_400_000),
    expiresAt: iso(200 * 86_400_000),
  },
];

async function setup(page: Page) {
  const deleted: string[] = [];
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        user,
        avatarUrl: null,
        suggestedHandle: user.handle,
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
  await page.route("**/api/drafts", (route) => route.fulfill({ json: { drafts } }));
  await page.route("**/api/drafts/*", (route) => {
    if (route.request().method() === "DELETE") {
      deleted.push(new URL(route.request().url()).pathname.split("/").at(-1) ?? "");
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/post-images/*", (route) =>
    route.fulfill({ contentType: "image/png", body: pixel }),
  );
  await page.route("**/api/gifs/**", (route) =>
    route.fulfill({ contentType: "image/png", body: pixel }),
  );
  await page.goto("/");
  return deleted;
}

test("the drafts list opens as a dialog with attachments, a close button and actions", async ({ page }) => {
  const deleted = await setup(page);
  await page.getByRole("form", { name: "Post composer" }).getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Drafts" }).click();
  const dialog = page.getByRole("dialog", { name: "Drafts" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(dialog.getByText("A long draft about the weekend trip.")).toBeVisible();
  await expect(dialog.getByRole("list", { name: "2 attached images" }).locator("img")).toHaveCount(2);
  await expect(dialog.getByText("Pick a color")).toBeVisible();
  await expect(dialog.getByText("Green")).toBeVisible();
  await expect(dialog.getByText("Anonymous poll")).toBeVisible();
  await expect(dialog.getByRole("img", { name: "Dancing cat" })).toBeVisible();
  await expect(dialog.getByText("Expires in 10 days")).toBeVisible();

  const poll = dialog.getByRole("listitem").filter({ hasText: "Pick a color" }).first();
  await poll.getByRole("button", { name: "Delete draft" }).click();
  await expect(poll.getByText("Delete this draft?")).toBeVisible();
  await poll.getByRole("button", { name: "Delete" }).click();
  await expect.poll(() => deleted).toEqual(["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]);

  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
});

test("clicking a draft closes the list and fills the composer", async ({ page }) => {
  await setup(page);
  await page.getByRole("form", { name: "Post composer" }).getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Drafts" }).click();
  const dialog = page.getByRole("dialog", { name: "Drafts" });
  await dialog.getByText("A long draft about the weekend trip.").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /What's on your mind|Write/ })).toHaveValue(
    /A long draft about the weekend trip/,
  );
});
