import type { Page } from "@playwright/test";

export const feedViewer = {
  id: "77777777-7777-4777-8777-777777777777",
  handle: "feed_viewer",
  displayName: "Feed viewer",
  avatarUrl: null,
  bannerUrl: null,
  bannerCrop: null,
};

export async function signInForFeed(page: Page) {
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        user: feedViewer,
        avatarUrl: null,
        suggestedHandle: feedViewer.handle,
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
}
