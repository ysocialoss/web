import { expect, test } from "@playwright/test";

const badge = (key: string, label: string, tooltip: string, rare = false, icon: string | null = null) => ({
  id: crypto.randomUUID(),
  key,
  label,
  icon,
  tooltip,
  rare,
});
const og = () => badge("og", "OG", "Joined before the big migration");
const developer = () => badge("developer", "Developer", "Developed this", true);

test.beforeEach(async ({ page }) => {
  const [ogMember, newMember, adminMember, manyBadges, developerMember, xmasMember] = [
    { id: "11111111-1111-4111-8111-111111111111", handle: "og_member", displayName: "OG Member", avatarUrl: null, pronouns: "they/them", badges: [og()] },
    {
      id: "22222222-2222-4222-8222-222222222222",
      handle: "new_member",
      displayName: "New Member",
      avatarUrl: null,
      github: { login: "new-member", contributionCount: 0 },
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      handle: "admin_member",
      displayName: "Admin Member",
      avatarUrl: null,
      isAdmin: true,
    },
    {
      id: "66666666-6666-4666-8666-666666666666",
      handle: "many_badges",
      displayName: "Many Badges",
      avatarUrl: null,
      badges: [
        og(),
        developer(),
        badge("moderator", "Moderator", "Helps keep ysocial safe", true),
        badge("bug-hunter", "Bug Hunter", "Helped find and report bugs"),
        badge("community-contributor", "Community Contributor", "Contributed to the community"),
        badge("event-winner", "Event Winner", "Won a community event"),
        badge("custom", "Organized a group ride", "Organized a group ride", false, "bike"),
      ],
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      handle: "dev_user",
      displayName: "Dev User",
      avatarUrl: null,
      github: { login: "contributor-login", contributionCount: 23 },
      badges: [og(), developer()],
    },
    {
      id: "55555555-5555-4555-8555-555555555555",
      handle: "xmas_member",
      displayName: "Xmas Member",
      avatarUrl: null,
      badges: [og()],
      cosmetics: [{ year: 2025, day: 7 }, { year: 2026, day: 7 }],
    },
  ] as const;
  const members = [ogMember, newMember, adminMember, manyBadges, developerMember, xmasMember];
  const serverNow = new Date().toISOString();

  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { authenticated: false } }),
  );
  await page.route("**/api/profiles/*", (route) => {
    const member = members.find(({ handle }) => route.request().url().endsWith("/" + handle));
    if (!member) return route.fallback();
    return route.fulfill({
      json: {
        profile: {
          ...member,
          bio: "",
          bannerUrl: null,
          bannerCrop: null,
          createdAt: serverNow,
          followerCount: 0,
          followingCount: 0,
        },
        isFollowing: false,
        isFollowedBy: false,
        posts: [],
        reposts: [],
        replies: [],
        serverNow,
      },
    });
  });
});

test("profiles show badges next to the pronouns with tooltips", async ({ page }) => {
  await page.goto("/@og_member");
  await expect(page.getByRole("heading", { name: "OG Member" })).toBeVisible();
  const tray = page.getByRole("group", { name: "Badges" });
  const ogBadge = tray.getByRole("button", { name: "OG", exact: true });
  const tooltip = page.getByRole("tooltip");
  await expect(page.getByText("they/them")).toBeVisible();
  const trayHeight = (await tray.boundingBox())?.height;
  const tileBox = await ogBadge.boundingBox();
  const artBox = await ogBadge.locator("img").boundingBox();
  expect(trayHeight).toBe(30);
  expect(tileBox!.height).toBe(24);
  expect(artBox!.y - tileBox!.y).toBe(tileBox!.y + tileBox!.height - (artBox!.y + artBox!.height));
  const pronounsBox = await page.getByText("they/them").boundingBox();
  const trayBox = await tray.boundingBox();
  expect(Math.abs(pronounsBox!.y + pronounsBox!.height / 2 - (trayBox!.y + trayBox!.height / 2))).toBeLessThan(16);
  await ogBadge.hover();
  await expect(tooltip).toContainText("OG");
  await expect(tooltip).toContainText("Joined before the big migration");
  await page.mouse.move(0, 0);
  await expect(tooltip).toBeHidden();
  await ogBadge.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(ogBadge).toBeFocused();
  await expect(tooltip).toContainText("Joined before the big migration");

  await page.goto("/@new_member");
  await expect(page.getByRole("heading", { name: "New Member" })).toBeVisible();
  await expect(page.getByRole("link", { name: "@new-member on GitHub" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Contributor/ })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Badges" })).toHaveCount(0);

  await page.goto("/@admin_member");
  await expect(page.getByRole("heading", { name: "Admin Member" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Badges" })).toHaveCount(0);

  await page.goto("/@dev_user");
  await expect(page.getByRole("heading", { name: "Dev User" })).toBeVisible();
  const developerBadge = tray.getByRole("button", { name: "Developer" });
  const contributorBadge = tray.getByRole("button", { name: "Contributor · 23" });
  await expect(developerBadge.locator("img")).toHaveCount(1);
  await expect(developerBadge.locator("span").first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(tray.getByRole("button")).toHaveText(["", "23", ""]);
  await expect(contributorBadge).toHaveText("23");
  await expect(tray.getByRole("button").nth(0)).toHaveAccessibleName("Developer");
  await expect(tray.getByRole("button").nth(1)).toHaveAccessibleName("Contributor · 23");
  await expect(tray.getByRole("button").nth(2)).toHaveAccessibleName("OG");
  await developerBadge.hover();
  await expect(tooltip).toContainText("Developed this");
  const githubLink = page.getByRole("link", { name: "@contributor-login on GitHub" });
  await expect(githubLink).toHaveAttribute("href", "https://github.com/contributor-login");
  await expect(githubLink).toHaveText("");
  await githubLink.hover();
  await expect(page.getByText("@contributor-login on GitHub", { exact: true })).toBeVisible();
  await contributorBadge.hover();
  await expect(page.getByRole("tooltip", { name: /23 public ysocialoss contributions/ })).toBeVisible();

  const githubUrl = "https://github.com/contributor-login";
  await page.context().route(githubUrl, (route) => route.fulfill({ body: "GitHub profile" }));
  const newTab = page.context().waitForEvent("page");
  await githubLink.click();
  const githubPage = await newTab;
  await expect(githubPage).toHaveURL(githubUrl);
  await githubPage.close();
});

test("extra badges collapse into a count that lists them all", async ({ page }) => {
  await page.goto("/@many_badges");
  const tray = page.getByRole("group", { name: "Badges" });
  await expect(tray.getByRole("button")).toHaveCount(6);
  await expect(tray.getByRole("button").nth(0)).toHaveAccessibleName("Developer");
  await expect(tray.getByRole("button").nth(1)).toHaveAccessibleName("Moderator");
  const more = tray.getByRole("button", { name: "Show all 7 badges" });
  await expect(more).toHaveText("+2");
  await more.click();
  const list = page.getByRole("dialog", { name: "Badges" });
  await expect(list.getByRole("listitem")).toHaveCount(7);
  await expect(list.getByText("Helps keep ysocial safe")).toBeVisible();
  await expect(list.getByText("Organized a group ride").first()).toBeVisible();
});

test.describe("profile badges on touch screens", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 393, height: 851 } });

  test("badge descriptions toggle on tap and dismiss on outside tap", async ({ page }) => {
    await page.goto("/@og_member");

    const badge = page.getByRole("button", { name: "OG", exact: true });
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toBeHidden();
    await badge.tap();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("Joined before the big migration");
    await badge.tap();
    await expect(tooltip).toBeHidden();

    await page.goto("/@dev_user");
    await page.getByRole("button", { name: "Developer" }).tap();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("Developed this");
    await page.getByText(/^Joined /).tap();
    await expect(tooltip).toBeHidden();
  });
});

test("several Christmas years share one badge", async ({ page }) => {
  await page.goto("/@xmas_member");
  await expect(page.getByRole("heading", { name: "Xmas Member" })).toBeVisible();
  const tray = page.getByRole("group", { name: "Badges" });
  await expect(tray.getByRole("button")).toHaveCount(2);
  await expect(tray.getByRole("button", { name: "Christmas 2025, 2026" })).toHaveCount(1);
});
