import { expect, test } from "@playwright/test";

const viewer = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "viewer",
  displayName: "Viewer Vic",
  avatarUrl: null,
  pronouns: "",
  bannerUrl: null,
  bannerCrop: null,
};
const session = {
  authenticated: true,
  needsOnboarding: false,
  pendingApproval: false,
  ban: null,
  user: viewer,
  avatarUrl: null,
  suggestedHandle: viewer.handle,
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) => route.fulfill({ json: session }));
  await page.route("**/api/posts*", (route) => route.fulfill({ json: { posts: [], nextCursor: null } }));
});

test("the status menu changes the status and tells the server", async ({ page }) => {
  let stored = "online";
  const saved: string[] = [];
  await page.route("**/api/presence", async (route) => {
    if (route.request().method() === "PUT") {
      stored = (route.request().postDataJSON() as { status: string }).status;
      saved.push(stored);
    }
    await route.fulfill({ json: { status: stored } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Account menu" }).first().click();
  const trigger = page.getByRole("button", { name: "Status: Online" });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByText("Switches to Idle")).toBeVisible();
  await page.getByRole("menuitemradio", { name: /Do Not Disturb/ }).click();
  await expect.poll(() => saved).toEqual(["dnd"]);
  await expect(page.getByRole("button", { name: "Status: Do Not Disturb" })).toBeVisible();
});

test("a stored status is shown and a window that stays unfocused turns idle", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    document.hasFocus = () => !(window as unknown as { away?: boolean }).away;
  });
  await page.route("**/api/presence", (route) => route.fulfill({ json: { status: "online" } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Account menu" }).first().click();
  await expect(page.getByRole("button", { name: "Status: Online" })).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { away: boolean }).away = true;
    window.dispatchEvent(new Event("blur"));
  });
  await page.clock.fastForward(4 * 60_000);
  await expect(page.getByRole("button", { name: "Status: Online" })).toBeVisible();
  await page.clock.fastForward(2 * 60_000);
  await expect(page.getByRole("button", { name: "Status: Idle" })).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { away: boolean }).away = false;
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByRole("button", { name: "Status: Online" })).toBeVisible();
});

test("do not disturb from the server shows the red status", async ({ page }) => {
  await page.route("**/api/presence", (route) => route.fulfill({ json: { status: "dnd" } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Account menu" }).first().click();
  await expect(page.getByRole("button", { name: "Status: Do Not Disturb" })).toBeVisible();
});

test("the heartbeat tells the server and the account menu shows the status without a dot on the avatar", async ({ page }) => {
  const beats: boolean[] = [];
  await page.route("**/api/presence", (route) => route.fulfill({ json: { status: "dnd" } }));
  await page.route("**/api/presence/seen", (route) => {
    beats.push((route.request().postDataJSON() as { away: boolean }).away);
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await expect.poll(() => beats).toEqual([false]);
  await page.getByRole("button", { name: "Account menu" }).first().click();
  await expect(page.getByRole("button", { name: "Status: Do Not Disturb" })).toBeVisible();
  await expect(page.locator("[data-user-status]")).toHaveCount(0);
});
