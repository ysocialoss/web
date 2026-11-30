import { expect, test } from "@playwright/test";

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "image_tester",
  displayName: "Image tester",
  avatarUrl: null,
};
const imageId = "11111111-1111-4111-8111-111111111111";
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("a post image reserves its space and shows a blurhash until it loads", async ({
  page,
}) => {
  const post = {
    id: "00000000-0000-4000-8000-000000000001",
    content: "Look at this",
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
    imageIds: [imageId],
    images: [
      {
        id: imageId,
        width: 600,
        height: 300,
        blurhash: "L5JhW_^3fQ^3}XoKfQoKfQfQfQfQ",
      },
    ],
  };
  const release = Promise.withResolvers<void>();

  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { authenticated: false } }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts", (route) =>
    route.fulfill({
      json: {
        posts: [post],
        nextCursor: null,
        serverNow: new Date().toISOString(),
      },
    }),
  );
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: null, posts: [] } }),
  );
  await page.route(`**/api/post-images/${imageId}`, async (route) => {
    await release.promise;
    return route.fulfill({ body: pixel, contentType: "image/png" });
  });

  try {
    await page.goto("/");
    const open = page.getByRole("button", { name: "Open attached image" });
    const box = open.locator("> span");
    await expect(box).toBeVisible();
    const size = await box.boundingBox();
    expect(size).not.toBeNull();
    expect(size!.width / size!.height).toBeCloseTo(2, 1);
    const canvas = box.locator("canvas");
    await expect(canvas).toHaveCSS("opacity", "1");
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement) => {
          const data = element
            .getContext("2d")!
            .getImageData(0, 0, element.width, element.height).data;
          return data.some((channel, index) => index % 4 !== 3 && channel > 0);
        }),
      )
      .toBe(true);
  } finally {
    release.resolve();
  }
  const image = page.getByRole("img", { name: "Attached image" });
  await expect(image).toHaveCSS("opacity", "1");
  await expect(
    page.getByRole("button", { name: "Open attached image" }).locator("canvas"),
  ).toHaveCSS("opacity", "0");
});
