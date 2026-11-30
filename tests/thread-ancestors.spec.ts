import { expect, test } from "@playwright/test";

const author = {
  id: "88888888-8888-4888-8888-888888888888",
  handle: "thread_tester",
  displayName: "Thread tester",
  avatarUrl: null,
};

function post(id: string, content: string, parentId: string | null) {
  return {
    id,
    content,
    author,
    parentId,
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

test("a topic reply keeps the post above it after opening the thread and going back", async ({
  page,
}) => {
  const parent = post(
    "00000000-0000-4000-8000-000000000001",
    "Parent post above the reply.",
    null,
  );
  const reply = post(
    "00000000-0000-4000-8000-000000000002",
    "Reply that mentions #context.",
    parent.id,
  );
  let holdTopic = false;

  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { authenticated: false } }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts?*", (route) => {
    if (holdTopic) return new Promise(() => {});
    return route.fulfill({
      json: {
        posts: [{ ...reply, ancestors: [parent] }],
        nextCursor: null,
        serverNow: new Date().toISOString(),
      },
    });
  });
  await page.route("**/api/posts/states?*", (route) =>
    route.fulfill({ json: { viewerId: null, posts: [] } }),
  );
  await page.route(`**/api/posts/${reply.id}/thread`, (route) =>
    route.fulfill({
      json: {
        post: reply,
        ancestors: [parent],
        replies: [],
        truncated: false,
        serverNow: new Date().toISOString(),
      },
    }),
  );

  await page.goto("/topics/context");
  await expect(page.getByText(parent.content)).toBeVisible();
  await expect(page.getByText(reply.content)).toBeVisible();

  await page.getByText(reply.content).click();
  await expect(page).toHaveURL(new RegExp(`/posts/${reply.id}$`));
  await expect(page.getByText(reply.content)).toBeVisible();

  holdTopic = true;
  await page.goBack();
  await expect(page).toHaveURL(/\/topics\/context$/);
  await expect(page.getByText(reply.content)).toBeVisible();
  await expect(page.getByText(parent.content)).toBeVisible();
});
