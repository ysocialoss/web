import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import type { Registration } from "../src/features/dms/dm-crypto";

const createdAt = new Date().toISOString();
const person = (id: string, handle: string, displayName: string) => ({ id, handle, displayName, avatarUrl: null, bannerUrl: null, bannerCrop: null });
const owner = person("11111111-1111-4111-8111-111111111111", "owner", "Olive");
const bob = person("22222222-2222-4222-8222-222222222222", "bob", "Bob");
const groupId = "44444444-4444-4444-8444-444444444444";
const callId = "88888888-8888-4888-8888-888888888888";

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

const call = (extra: object) => ({
  id: callId, conversationId: groupId, startedBy: bob.id, startedAt: createdAt, participants: [bob], ringing: [], myRingMs: null, ...extra,
});

test("a called person sees the speaker icon, a join prompt and can decline", async ({ page }) => {
  const { live } = await setup(page);
  let calls: object[] = [];
  let declined = 0;
  await page.route("**/api/dms/calls", (route) => route.fulfill({ json: { calls } }));
  await page.route(`**/api/dms/conversations/${groupId}/call/decline`, (route) => {
    declined++;
    calls = [];
    return route.fulfill({ status: 204 });
  });
  await page.goto("/messages");
  const row = page.getByRole("link", { name: /Crew/ });
  await expect(row).toBeVisible();
  await expect(row.locator("[data-dm-call-indicator]")).toHaveCount(0);

  calls = [call({ myRingMs: 30_000 })];
  live().send(JSON.stringify({ type: "call", id: callId }));
  await expect(row.locator("[data-dm-call-indicator=ringing]")).toBeVisible();
  await expect(page.locator("[data-call-badge=ringing]:visible").first()).toBeVisible();
  await expect(row.getByText(/unread/)).toHaveCount(0);

  const incoming = page.getByRole("region", { name: "Incoming call" }).first();
  await expect(incoming.getByRole("button", { name: "Accept the call" })).toBeVisible();
  await expect(incoming.getByRole("button", { name: "Decline the call" })).toBeVisible();
  await row.click();
  await expect(page.getByRole("region", { name: "Incoming call" })).toHaveCount(0);
  const banner = page.getByRole("region", { name: "Call" });
  await expect(banner).toContainText("Bob is calling");
  await banner.getByRole("button", { name: "Decline" }).click();
  await expect(banner.getByRole("button", { name: "Decline" })).toHaveCount(0);
  await expect(banner.getByRole("button", { name: "Join" })).toBeVisible();
  expect(declined).toBe(1);
});

test("a ring that runs out keeps the call banner", async ({ page }) => {
  const { live } = await setup(page);
  await page.route("**/api/dms/calls", (route) => route.fulfill({ json: { calls: [call({ myRingMs: 1500 })] } }));
  await page.goto(`/messages/${groupId}`);
  live().send(JSON.stringify({ type: "call", id: callId }));
  const banner = page.getByRole("region", { name: "Call" });
  await expect(banner).toContainText("Bob is calling");
  await expect(banner).not.toContainText("is calling", { timeout: 5000 });
  await expect(banner.getByRole("button", { name: "Join" })).toBeVisible();
});
