import { expect, test, type Page } from "@playwright/test";
import type { WireMessage } from "../src/features/dms/dm-api";
import type { Registration } from "../src/features/dms/dm-crypto";

const sender = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "sender",
  displayName: "Sender",
  avatarUrl: null,
  bannerUrl: null,
  bannerCrop: null,
};
const recipient = {
  ...sender,
  id: "22222222-2222-4222-8222-222222222222",
  handle: "recipient",
  displayName: "Recipient",
};
const conversationId = "44444444-4444-4444-8444-444444444444";
const createdAt = new Date().toISOString();
const threadPath = `/api/dms/conversations/${conversationId}`;
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function rootDevice(registration: Registration) {
  return {
    ...registration,
    root: true,
    approvedBy: null,
    approval: null,
    revokedAt: null,
    revokedBy: null,
    revocation: null,
    label: "Test browser",
    createdAt,
  };
}

async function setupBrowser(page: Page, user: typeof sender) {
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        needsOnboarding: false,
        user,
        avatarUrl: null,
        suggestedHandle: user.handle,
      },
    }),
  );
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.routeWebSocket("**/api/dms/live", (socket) => {
    socket.send(JSON.stringify({ type: "ready" }));
  });
  await page.goto("/report");
  return page.evaluate(
    async ({ modulePath, userId }) => {
      const { createLocalDevice }: typeof import("../src/features/dms/dm-storage") =
        await import(modulePath);
      const { id, encryptionKey, signingKey, proof } = await createLocalDevice(userId);
      return { id, userId, encryptionKey, signingKey, proof };
    },
    { modulePath: "/src/features/dms/dm-storage.ts", userId: user.id },
  );
}

async function openConversation(page: Page, metered: boolean) {
  const imageId = crypto.randomUUID();
  const otherPage = await page.context().browser()!.newPage();
  const [self, peer] = (
    await Promise.all([
      setupBrowser(page, sender),
      setupBrowser(otherPage, recipient),
    ])
  ).map(rootDevice);
  const invite = { inviteStatus: "accepted", invitedBy: null };
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: 0, requests: 0 } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({ json: { conversations: [] } }));
  await page.route(`**${threadPath}?*`, (route) =>
    route.fulfill({ json: { ...invite, members: [sender, recipient], devices: [self, peer] } }),
  );
  await page.route(`**${threadPath}/read`, (route) => route.fulfill({ status: 204 }));
  const { message, encrypted } = await otherPage.evaluate(
    async ({ storagePath, cryptoPath, payloadPath, filesPath, conversationId, self, peer, createdAt, imageId, bytes }) => {
      const { readLocalDevice }: typeof import("../src/features/dms/dm-storage") = await import(storagePath);
      const { encryptMessage }: typeof import("../src/features/dms/dm-crypto") = await import(cryptoPath);
      const { encodePayload }: typeof import("../src/features/dms/message-payload") = await import(payloadPath);
      const { encryptFile, fileBinding }: typeof import("../src/features/dms/dm-files") = await import(filesPath);
      const device = await readLocalDevice(peer.userId);
      if (!device) throw new Error("Peer device missing");
      const { data, key, iv } = await encryptFile(
        new Blob([new Uint8Array(bytes)], { type: "image/png" }),
        fileBinding(conversationId, imageId),
      );
      const payload = encodePayload({
        text: "",
        file: {
          id: imageId, key, iv, mime: "image/png", name: "photo.png", size: 3_400_000,
          width: 900, height: 600, blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
        },
      });
      const id = crypto.randomUUID();
      const body = await encryptMessage(conversationId, id, device, [self], payload);
      const message: WireMessage = {
        ...body, senderId: peer.userId, envelope: body.envelopes[self.id], sequence: "1",
        createdAt, editedAt: null, reactions: [], votes: [],
      };
      return { message, encrypted: [...data] };
    },
    {
      storagePath: "/src/features/dms/dm-storage.ts",
      cryptoPath: "/src/features/dms/dm-crypto.ts",
      payloadPath: "/src/features/dms/message-payload.ts",
      filesPath: "/src/features/dms/dm-files.ts",
      conversationId, self, peer, createdAt, imageId, bytes: [...pixel],
    },
  );
  const downloads = { count: 0 };
  await page.route(`**${threadPath}/attachments/${imageId}`, (route) => {
    downloads.count++;
    return route.fulfill({ contentType: "application/octet-stream", body: Buffer.from(encrypted) });
  });
  await page.route(`**${threadPath}/messages?*`, (route) =>
    route.fulfill({ json: { messages: [message], more: false } }),
  );
  if (metered)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", {
        configurable: true,
        value: { type: "cellular", saveData: false, effectiveType: "4g", addEventListener() {}, removeEventListener() {} },
      });
    });
  await page.goto(`/messages/${conversationId}`);
  return { downloads, otherPage };
}

test("an image in a chat downloads on its own on an unmetered connection", async ({ page }) => {
  const { downloads, otherPage } = await openConversation(page, false);
  try {
    await expect(page.getByRole("button", { name: "Open photo.png" })).toBeVisible();
    expect(downloads.count).toBe(1);
  } finally {
    await otherPage.close();
  }
});

test("a metered connection shows the blurhash with a download button instead of fetching", async ({ page }) => {
  const { downloads, otherPage } = await openConversation(page, true);
  try {
    const download = page.getByRole("button", { name: "Download photo.png" });
    await expect(download).toBeVisible();
    await expect(download).toContainText("3.2 MB");
    const placeholder = page.locator("[data-metered]");
    await expect(placeholder.locator("canvas")).toBeVisible();
    const box = await placeholder.boundingBox();
    expect(box!.width / box!.height).toBeCloseTo(1.5, 1);
    expect(downloads.count).toBe(0);
    await download.click();
    await expect(page.getByRole("button", { name: "Open photo.png" })).toBeVisible();
    expect(downloads.count).toBe(1);
  } finally {
    await otherPage.close();
  }
});
