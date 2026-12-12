import { expect, test } from "@playwright/test";
import type { Registration } from "../src/features/dms/dm-crypto";

const createdAt = new Date().toISOString();
const person = (id: string, handle: string, displayName: string) => ({ id, handle, displayName, avatarUrl: null, bannerUrl: null, bannerCrop: null });
const owner = person("11111111-1111-4111-8111-111111111111", "owner", "Olive");
const bob = person("22222222-2222-4222-8222-222222222222", "bob", "Bob");
const groupId = "44444444-4444-4444-8444-444444444444";

function rootDevice(registration: Registration) {
  return { ...registration, root: true, approvedBy: null, approval: null, revokedAt: null, revokedBy: null, revocation: null, label: "Test browser", createdAt };
}

const total = 40;

test("opening a chat with unread messages scrolls to a separator and keeps them unread until the bottom", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.route("**/auth/me", (route) => route.fulfill({
    json: { authenticated: true, needsOnboarding: false, user: owner, avatarUrl: null, suggestedHandle: owner.handle },
  }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.routeWebSocket("**/api/dms/live", (socket) => socket.send(JSON.stringify({ type: "ready" })));
  await page.goto("/report");
  const registrations = await page.evaluate(async ({ modulePath, ids }) => {
    const { createLocalDevice }: typeof import("../src/features/dms/dm-storage") = await import(modulePath);
    return Promise.all(ids.map(async (userId) => {
      const { id, encryptionKey, signingKey, proof } = await createLocalDevice(userId);
      return { id, userId, encryptionKey, signingKey, proof };
    }));
  }, { modulePath: "/src/features/dms/dm-storage.ts", ids: [owner.id, bob.id] });
  const [self, other] = registrations.map(rootDevice);
  const wire = await page.evaluate(async ({ storagePath, cryptoPath, conversationId, self, peer, createdAt, count }) => {
    const { readLocalDevice }: typeof import("../src/features/dms/dm-storage") = await import(storagePath);
    const { encryptMessage }: typeof import("../src/features/dms/dm-crypto") = await import(cryptoPath);
    const device = await readLocalDevice(peer.userId);
    if (!device) throw new Error("Peer device missing");
    return Promise.all(Array.from({ length: count }, async (_, index) => {
      const body = await encryptMessage(conversationId, crypto.randomUUID(), device, [self], `Line ${index + 1} of the unread backlog`);
      return { ...body, senderId: peer.userId, envelope: body.envelopes[self.id], sequence: String(index + 1), createdAt, editedAt: null, reactions: [], votes: [] };
    }));
  }, { storagePath: "/src/features/dms/dm-storage.ts", cryptoPath: "/src/features/dms/dm-crypto.ts", conversationId: groupId, self, peer: other, createdAt, count: total + 12 });
  const unread = wire.slice(12).map(({ id }) => id);
  const members = [
    { ...owner, role: "owner", status: "accepted", joinedSequence: "0", receives: true },
    { ...bob, role: "member", status: "accepted", joinedSequence: "0", receives: true },
  ];
  const reads = new Set<string>();
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: unread.length, requests: 0 } }));
  await page.route("**/api/dms/calls", (route) => route.fulfill({ json: { calls: [] } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({
    json: { conversations: [{ id: groupId, kind: "group", name: "Crew", role: "owner", peer: null, members, inviteStatus: "accepted", invitedBy: null, lastMessageAt: createdAt }] },
  }));
  await page.route(`**/api/dms/conversations/${groupId}?*`, (route) => route.fulfill({
    json: { kind: "group", name: "Crew", inviteStatus: "accepted", invitedBy: null, members, devices: [self, other] },
  }));
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => route.fulfill({ json: { messages: wire, more: false } }));
  await page.route(`**/api/dms/conversations/${groupId}/unread-messages`, (route) => route.fulfill({ json: { ids: unread } }));
  await page.route(`**/api/dms/conversations/${groupId}/read`, (route) => {
    for (const id of route.request().postDataJSON().messageIds as string[]) reads.add(id);
    return route.fulfill({ status: 204 });
  });
  await page.goto(`/messages/${groupId}`);
  const history = page.getByLabel("Message history");
  const separator = page.locator("[data-unread-separator]");
  await expect(separator).toBeVisible();
  const frame = (await history.boundingBox())!;
  const line = (await separator.boundingBox())!;
  const middle = (line.y + line.height / 2 - frame.y) / frame.height;
  expect(middle).toBeGreaterThan(0.25);
  expect(middle).toBeLessThan(0.75);
  await page.waitForTimeout(1500);
  expect(unread.some((id) => reads.has(id))).toBe(false);
  await history.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => unread.every((id) => reads.has(id))).toBe(true);
});
