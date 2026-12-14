import { expect, test } from "@playwright/test";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "dustson",
  displayName: "Dust",
  avatarUrl: null,
  pronouns: "",
  bannerUrl: null,
  bannerCrop: null,
};

test("the login page follows where people came from and marks the last used login", async ({ page }) => {
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/auth/me", (route) => route.fulfill({ json: { authenticated: false } }));
  await page.addInitScript(() => localStorage.setItem("last-login", "cns"));

  await page.goto("/login?from=like");
  await expect(page.getByRole("heading", { name: "Show some love" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
  const cns = page.getByRole("link", { name: /Continue with CNS/ });
  await expect(cns).toHaveAttribute("href", "/auth/login");
  await expect(cns).toContainText("Last used");
  for (const name of ["Google", "Discord", "GitHub"]) {
    const provider = page.getByRole("button", { name: `Continue with ${name}` });
    await expect(provider).toHaveAttribute("aria-disabled", "true");
    await expect(provider).toHaveAccessibleDescription("Coming soon");
  }

  await page.goto("/login?error=account_banned");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("This account is banned.");
});

test("onboarding is one page that saves the feed choice and goes straight to the feed", async ({ page }) => {
  let onboarded = false;
  const created: unknown[] = [];
  const preferences: unknown[] = [];
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/posts*", (route) => route.fulfill({ json: { posts: [], nextCursor: null, serverNow: new Date().toISOString() } }));
  await page.route("**/api/profiles/*/availability", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: onboarded
        ? { authenticated: true, needsOnboarding: false, pendingApproval: true, ban: null, feedChoiceNeeded: false, termsCurrent: true, user, avatarUrl: null, suggestedHandle: "dustson" }
        : { authenticated: true, needsOnboarding: true, user: null, avatarUrl: null, suggestedHandle: "dustson", suggestedDisplayName: "Dust" },
    }),
  );
  await page.route("**/auth/profile", (route) => {
    created.push(route.request().postDataJSON());
    onboarded = true;
    return route.fulfill({ status: 201, json: { user } });
  });
  await page.route("**/api/feed/preferences", (route) => {
    preferences.push(route.request().postDataJSON());
    return route.fulfill({ json: { personalize: true, chosen: true, cleared: 0 } });
  });

  await page.goto("/");
  await page.waitForURL((url) => url.pathname === "/onboarding");
  await expect(page.getByRole("heading", { name: "Pick your handle" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Display name" })).toHaveValue("Dust");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "he/him" }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your feed, your call" })).toBeVisible();
  await expect(page.getByText("Track you outside ysocial")).toBeVisible();
  await page.getByRole("button", { name: /Keep it simple/ }).dblclick();
  await expect(page.getByRole("group", { name: "Keep it simple?" })).toBeFocused();
  await expect(page.locator(".ap-choice")).toHaveAttribute("inert", "");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: /Keep it simple/ })).toBeFocused();
  await expect(page.locator(".ap-confirm")).toHaveAttribute("inert", "");
  await page.getByRole("button", { name: /Tune it for me/ }).click();
  await expect(page.getByRole("group", { name: "Tune it for me?" })).toBeVisible();
  expect(created).toEqual([]);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();

  await page.waitForURL((url) => url.pathname === "/");
  expect(created).toEqual([{ handle: "dustson", pronouns: "he/him", displayName: "Dust", acceptTerms: true, ageConfirmed: true }]);
  expect(preferences).toEqual([{ personalize: true }]);
  await expect(page.getByText("You're on the waitlist.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("people can delete an unfinished signup from the onboarding page", async ({ page }) => {
  let deleted = false;
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/profiles/*/availability", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/auth/me", (route) => {
    if (route.request().method() === "DELETE") {
      deleted = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: deleted
        ? { authenticated: false }
        : { authenticated: true, needsOnboarding: true, user: null, avatarUrl: null, suggestedHandle: "dustson", suggestedDisplayName: "Dust" },
    });
  });

  await page.goto("/onboarding");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("You can sign up again any time.");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  expect(deleted).toBe(true);
  await expect(page.getByText("Account deleted")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});
