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
  await expect(incoming.locator(`[data-caller-avatar="${bob.id}"]`)).toHaveCount(1);
  await expect(incoming.locator("[data-ringing-avatar]")).toHaveCount(0);
  await row.click();
  await expect(page.getByRole("region", { name: "Incoming call" })).toHaveCount(0);
  const banner = page.getByRole("region", { name: "Call" });
  await expect(banner).toContainText("Bob is calling");
  await expect(banner.locator(`[data-caller-avatar="${bob.id}"]`)).toBeVisible();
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

test("the caller sees grey lines around the person being called", async ({ page }) => {
  await setup(page);
  const ringing = [{ user: bob, ringMs: 20_000 }];
  await page.route("**/api/dms/calls", (route) => route.fulfill({
    json: { calls: [call({ startedBy: owner.id, participants: [owner], ringing, myRingMs: null })] },
  }));
  await page.goto(`/messages/${groupId}`);
  const banner = page.getByRole("region", { name: "Call" });
  await expect(banner.locator(`[data-ringing-avatar="${bob.id}"]`)).toBeVisible();
  await expect(banner.locator("[data-caller-avatar]")).toHaveCount(0);
  await expect(banner.locator(`[data-ringing-avatar="${bob.id}"] .border-green-500`)).toHaveCount(0);
});

test("calls are one line that updates from started to missed", async ({ page }) => {
  const { live } = await setup(page);
  const startedAt = new Date(Date.now() - 125_000).toISOString();
  const eventId = "99999999-9999-4999-8999-999999999999";
  const message = (id: string, sequence: string, actorId: string, call: object | undefined) => ({
    id, kind: "system", senderId: actorId, senderDeviceId: callId, version: 0, iv: "", ciphertext: "", signature: "",
    envelope: null, sequence, createdAt: startedAt, editedAt: null, reactions: [], votes: [], readBy: [],
    system: { type: "call", actorId, callId: id }, call,
  });
  let status: object = { startedAt, endedAt: null, joinedIds: [bob.id] };
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => route.fulfill({
    json: { messages: [message(eventId, "1", bob.id, status)], more: false },
  }));
  await page.route(`**/api/dms/conversations/${groupId}/messages/${eventId}?*`, (route) => route.fulfill({
    json: { message: message(eventId, "1", bob.id, status) },
  }));
  await page.goto(`/messages/${groupId}`);
  const line = page.locator(`[data-call-event="${eventId}"]`);
  await expect(line).toHaveText("Bob started a call");
  status = { startedAt, endedAt: new Date(Date.parse(startedAt) + 125_000).toISOString(), joinedIds: [bob.id] };
  live().send(JSON.stringify({ type: "conversation", id: groupId, roster: false, message: eventId }));
  await expect(line).toHaveText("You missed a call from Bob that lasted 2 minutes");
  await expect(page.locator("[data-call-event]")).toHaveCount(1);
  status = { startedAt, endedAt: new Date(Date.parse(startedAt) + 20_000).toISOString(), joinedIds: [bob.id, owner.id] };
  live().send(JSON.stringify({ type: "conversation", id: groupId, roster: false, message: eventId }));
  await expect(line).toHaveText("Bob started a call that lasted a few seconds");
});
