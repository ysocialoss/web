import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import type { Registration } from "../src/features/dms/dm-crypto";

const createdAt = new Date().toISOString();
const person = (id: string, handle: string, displayName: string) => ({ id, handle, displayName, avatarUrl: null, bannerUrl: null, bannerCrop: null });
const owner = person("11111111-1111-4111-8111-111111111111", "owner", "Olive");
const bob = person("22222222-2222-4222-8222-222222222222", "bob", "Bob");
const groupId = "44444444-4444-4444-8444-444444444444";

function rootDevice(registration: Registration) {
  return { ...registration, root: true, approvedBy: null, approval: null, revokedAt: null, revokedBy: null, revocation: null, label: "Test browser", createdAt };
}

async function setup(page: Page) {
  let live: WebSocketRoute | undefined;
  await page.route("**/auth/me", (route) => route.fulfill({
    json: { authenticated: true, needsOnboarding: false, user: owner, avatarUrl: null, suggestedHandle: owner.handle },
  }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.routeWebSocket("**/api/dms/live", (socket) => {
    live = socket;
    socket.send(JSON.stringify({ type: "ready" }));
  });
  await page.goto("/report");
  const self = rootDevice(await page.evaluate(async ({ modulePath, userId }) => {
    const { createLocalDevice }: typeof import("../src/features/dms/dm-storage") = await import(modulePath);
    const { id, encryptionKey, signingKey, proof } = await createLocalDevice(userId);
    return { id, userId, encryptionKey, signingKey, proof };
  }, { modulePath: "/src/features/dms/dm-storage.ts", userId: owner.id }));
  const members = [
    { ...owner, role: "owner", status: "accepted", joinedSequence: "0", receives: true },
    { ...bob, role: "member", status: "accepted", joinedSequence: "0", receives: true },
  ];
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: 0, requests: 0 } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({
    json: { conversations: [{ id: groupId, kind: "group", name: "Crew", role: "owner", peer: null, members, inviteStatus: "accepted", invitedBy: null, lastMessageAt: createdAt }] },
  }));
  await page.route(`**/api/dms/conversations/${groupId}?*`, (route) => route.fulfill({
    json: { kind: "group", name: "Crew", inviteStatus: "accepted", invitedBy: null, members, devices: [self] },
  }));
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => route.fulfill({ json: { messages: [], more: false } }));
  await page.route(`**/api/dms/conversations/${groupId}/read`, (route) => route.fulfill({ status: 204 }));
  return { live: () => live! };
}

test("a new message outside the open chat is looked up for the sound", async ({ page }) => {
  const { live } = await setup(page);
  let lookups = 0;
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => {
    lookups++;
    return route.fulfill({ json: { messages: [], more: false } });
  });
  await page.goto("/messages");
  await expect(page.getByRole("link", { name: /Crew/ })).toBeVisible();
  const before = lookups;
  live().send(JSON.stringify({ type: "conversation", id: groupId, roster: false }));
  await expect.poll(() => lookups).toBeGreaterThan(before);
});

test("a desktop tab in the background keeps listening for new messages", async ({ page }) => {
  const { live } = await setup(page);
  let lookups = 0;
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => {
    lookups++;
    return route.fulfill({ json: { messages: [], more: false } });
  });
  await page.goto("/messages");
  await expect(page.getByRole("link", { name: /Crew/ })).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const before = lookups;
  live().send(JSON.stringify({ type: "conversation", id: groupId, roster: false }));
  await expect.poll(() => lookups).toBeGreaterThan(before);
});

test("right-clicking a chat offers to mute it", async ({ page }) => {
  await setup(page);
  let body: unknown;
  await page.route(`**/api/dms/conversations/${groupId}/mute`, (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });
  await page.goto("/messages");
  const row = page.getByRole("link", { name: /Crew/ });
  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mute conversation" }).click();
  await expect.poll(() => body).toEqual({ muted: true });
});
