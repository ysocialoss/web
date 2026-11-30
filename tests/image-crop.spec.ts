import { expect, test, type Page } from "@playwright/test";

const user = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "crop_tester",
  displayName: "Crop tester",
  avatarUrl: null,
  bannerUrl: null,
  bannerCrop: null,
};
const draftId = "ba8754c0-e0bc-4725-903f-c9cee4dfd624";

async function wideImage(page: Page, width: number, height: number) {
  const bytes = await page.evaluate(
    async ({ width, height }) => {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d")!;
      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#f97316");
      gradient.addColorStop(1, "#4f46e5");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { width, height },
  );
  return Buffer.from(bytes);
}

async function dimensions(page: Page, body: Buffer) {
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    return { width: bitmap.width, height: bitmap.height };
  }, [...body]);
}

async function setup(page: Page) {
  const uploads: Buffer[] = [];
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
      return route.fulfill({
        json: { notifications: [], unreadCount: 0, nextCursor: null },
      });
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/post-images", (route) => {
    const body = route.request().postDataBuffer();
    if (body) uploads.push(body);
    return route.fulfill({ status: 201, json: { id: draftId } });
  });
  await page.route("**/api/post-images/*", (route) =>
    route.fulfill({ status: 204 }),
  );
  await page.goto("/");
  return uploads;
}

async function pick(page: Page, name: string, buffer: Buffer) {
  const attach = page.getByRole("button", { name: "Attach image" }).first();
  const chooser = page.waitForEvent("filechooser");
  await attach.click();
  await (await chooser).setFiles({ name, mimeType: "image/png", buffer });
}

test("a picked image can be cropped to a square before it is uploaded", async ({ page }) => {
  const uploads = await setup(page);
  const source = await wideImage(page, 600, 300);
  await pick(page, "wide.png", source);
  const dialog = page.getByRole("dialog", { name: "Crop image" });
  await expect(dialog).toBeVisible();
  expect(uploads).toHaveLength(0);
  await dialog.getByRole("button", { name: "1:1" }).click();
  const crop = dialog.getByRole("button", { name: "Crop and add" });
  await expect(crop).toBeEnabled();
  await crop.click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => uploads.length).toBe(1);
  const size = await dimensions(page, uploads[0]!);
  expect(size.width).toBe(size.height);
  expect(size.width).toBeLessThan(600);
  await expect(page.getByRole("img", { name: "Attached image 1" })).toBeVisible();
});

test("cancelling the crop adds nothing and using the original uploads it untouched", async ({ page }) => {
  const uploads = await setup(page);
  const source = await wideImage(page, 400, 200);
  await pick(page, "first.png", source);
  const dialog = page.getByRole("dialog", { name: "Crop image" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(uploads).toHaveLength(0);
  await expect(page.getByRole("img", { name: "Attached image 1" })).toHaveCount(0);

  await pick(page, "second.png", source);
  await page.getByRole("dialog", { name: "Crop image" }).getByRole("button", { name: "Use original" }).click();
  await expect.poll(() => uploads.length).toBe(1);
  expect(uploads[0]!.equals(source)).toBe(true);
});
