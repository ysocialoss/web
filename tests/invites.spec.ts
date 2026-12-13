import { expect, test, type Page } from "@playwright/test";

const viewer = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "viewer",
  displayName: "Viewer Vic",
  avatarUrl: null,
  pronouns: "",
  bannerUrl: null,
  bannerCrop: null,
};
const approved = {
  authenticated: true,
  needsOnboarding: false,
  pendingApproval: false,
  ban: null,
  user: viewer,
  avatarUrl: null,
  suggestedHandle: viewer.handle,
};
const code = "AbCdEfGhIjKlMnOpQrStUv";

async function base(page: Page, session: unknown) {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) => route.fulfill({ json: session }));
  await page.route("**/api/domains", (route) => route.fulfill({ json: { domains: [], max: 10 } }));
  await page.route("**/api/connections", (route) => route.fulfill({ json: { providers: [] } }));
  await page.route("**/api/github", (route) => route.fulfill({ json: { configured: false, github: null } }));
  await page.route("**/api/notifications/push*", (route) =>
    route.fulfill({
      json: { publicKey: null, subscribed: false, promptDismissed: true, hideContent: false, mutedUntil: null, mutedForever: false },
    }),
  );
  await page.route("**/api/notifications/preferences", (route) => route.fulfill({ json: { mutedKinds: [] } }));
}

test("settings list invites, create a link and revoke one", async ({ page }) => {
  await base(page, approved);
  const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  let invites = [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", code, createdAt: iso(-1), expiresAt: iso(29), redeemedAt: null, status: "open", redeemedBy: null },
    {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      code: "ZyXwVuTsRqPoNmLkJiHgFe",
      createdAt: iso(-5),
      expiresAt: iso(25),
      redeemedAt: iso(-2),
      status: "redeemed",
      redeemedBy: { handle: "newfriend", displayName: "New friend" },
    },
  ];
  const allowance = 3;
  const state = () => ({
    allowance,
    used: invites.length,
    remaining: allowance - invites.length,
    invites,
  });
  await page.route("**/api/invites", async (route) => {
    if (route.request().method() === "POST") {
      const created = {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        code: "QwErTyUiOpAsDfGhJkLzXc",
        createdAt: iso(0),
        expiresAt: iso(30),
        redeemedAt: null,
        status: "open",
        redeemedBy: null,
      };
      invites = [created, ...invites];
      return route.fulfill({ status: 201, json: created });
    }
    return route.fulfill({ json: state() });
  });
  let revoked = "";
  await page.route("**/api/invites/*", (route) => {
    revoked = route.request().url().split("/").pop() ?? "";
    invites = invites.map((invite) => invite.id === revoked ? { ...invite, status: "revoked" } : invite);
    return route.fulfill({ status: 204, body: "" });
  });

  await page.goto("/settings/account");
  const dialog = page.getByRole("dialog", { name: "Account settings" });
  await expect(dialog.getByText("1 invite left")).toBeVisible();
  await expect(dialog.getByText("Joined as @newfriend")).toBeVisible();
  await expect(dialog.getByText(`/invite/${code}`)).toBeVisible();
  const linkBox = await dialog.getByText(`/invite/${code}`).boundingBox();
  const copyBox = await dialog.getByRole("button", { name: "Copy invite link" }).first().boundingBox();
  const revokeBox = await dialog.getByRole("button", { name: "Revoke invite" }).first().boundingBox();
  const middle = (box: { y: number; height: number } | null) => (box ? box.y + box.height / 2 : NaN);
  expect(Math.abs(middle(copyBox) - middle(linkBox))).toBeLessThan(1);
  expect(Math.abs(middle(revokeBox) - middle(linkBox))).toBeLessThan(1);
  await dialog.getByText("Joined as @newfriend").scrollIntoViewIfNeeded();
  await dialog.getByRole("button", { name: "Delete", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/tmp/ysocial-review/08-invites/settings-invites.png" });

  await dialog.getByRole("button", { name: "Create link" }).click();
  await expect(dialog.getByText("0 invites left")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Create link" })).toBeDisabled();

  await dialog.getByRole("button", { name: "Revoke invite" }).first().click();
  await expect(dialog.getByText("Revoked")).toBeVisible();
  await expect(dialog.getByText("0 invites left")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Create link" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Copy invite link" })).toHaveCount(1);
  expect(revoked).toBe("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
});

test("an invite link leads signed-out visitors to sign up with the code", async ({ page }) => {
  await base(page, { authenticated: false });
  await page.route(`**/api/invites/${code}`, (route) =>
    route.fulfill({ json: { valid: true, inviter: { handle: "viewer", displayName: "Viewer Vic" } } }),
  );
  await page.goto(`/invite/${code}`);
  await expect(page.getByRole("heading", { name: "Skip the line" })).toBeVisible();
  await expect(page.getByText("@viewer invited you")).toBeVisible();
  await page.getByRole("button", { name: "Accept invite" }).click();
  await page.waitForURL((url) => url.pathname === "/login" && url.searchParams.get("from") === "invite");
  await expect(page.getByText("Invited by Viewer Vic")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Skip the line" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Continue with CNS/ })).toHaveAttribute(
    "href",
    `/auth/login?invite=${code}`,
  );
});

test("an expired invite link explains what to do", async ({ page }) => {
  await base(page, { authenticated: false });
  await page.route(`**/api/invites/${code}`, (route) =>
    route.fulfill({ json: { valid: false, inviter: null } }),
  );
  await page.goto(`/invite/${code}`);
  await expect(page.getByRole("heading", { name: "This invite's gone" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept invite" })).toHaveCount(0);
  await page.screenshot({ path: "/tmp/ysocial-review/08-invites/landing-invalid.png" });
});

test("a waitlisted member can redeem an invite link", async ({ page }) => {
  await base(page, { ...approved, pendingApproval: true });
  await page.route(`**/api/invites/${code}`, (route) =>
    route.fulfill({ json: { valid: true, inviter: { handle: "viewer", displayName: "Viewer Vic" } } }),
  );
  let redeemed: unknown = null;
  await page.route("**/api/invites/redeem", (route) => {
    redeemed = route.request().postDataJSON();
    return route.fulfill({ status: 204, body: "" });
  });
  await page.goto(`/invite/${code}`);
  await expect(page.getByRole("button", { name: "Use invite" })).toBeVisible();
  await page.screenshot({ path: "/tmp/ysocial-review/08-invites/landing-waitlisted.png" });
  await page.getByRole("button", { name: "Use invite" }).click();
  await expect.poll(() => redeemed).toEqual({ code });
});
