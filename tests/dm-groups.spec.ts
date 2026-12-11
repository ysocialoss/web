import { expect, test, type Page } from "@playwright/test";
import type { EncryptedMessage, Registration } from "../src/features/dms/dm-crypto";

const createdAt = new Date().toISOString();
const person = (id: string, handle: string, displayName: string) => ({ id, handle, displayName, avatarUrl: null, bannerUrl: null, bannerCrop: null });
const owner = person("11111111-1111-4111-8111-111111111111", "owner", "Olive");
const bob = person("22222222-2222-4222-8222-222222222222", "bob", "Bob");
const carol = person("33333333-3333-4333-8333-333333333333", "carol", "Carol");
const dave = person("55555555-5555-4555-8555-555555555555", "dave", "Dave");
const groupId = "44444444-4444-4444-8444-444444444444";
const createdEvent = "66666666-6666-4666-8666-666666666666";

function rootDevice(registration: Registration) {
  return { ...registration, root: true, approvedBy: null, approval: null, revokedAt: null, revokedBy: null, revocation: null, label: "Test browser", createdAt };
}

async function setupBrowser(page: Page, user: typeof owner) {
  await page.route("**/auth/me", (route) => route.fulfill({
    json: { authenticated: true, needsOnboarding: false, user, avatarUrl: null, suggestedHandle: user.handle },
  }));
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.routeWebSocket("**/api/dms/live", (socket) => socket.send(JSON.stringify({ type: "ready" })));
  await page.goto("/report");
  return rootDevice(await page.evaluate(async ({ modulePath, userId }) => {
    const { createLocalDevice }: typeof import("../src/features/dms/dm-storage") = await import(modulePath);
    const { id, encryptionKey, signingKey, proof } = await createLocalDevice(userId);
    return { id, userId, encryptionKey, signingKey, proof };
  }, { modulePath: "/src/features/dms/dm-storage.ts", userId: user.id }));
}

/** Sets up the owner's browser with a three-person group and returns what the page sent. */
async function groupChat(page: Page, browser: import("@playwright/test").Browser) {
  const others = await Promise.all([bob, carol].map(async (user) => {
    const other = await browser.newPage();
    const device = await setupBrowser(other, user);
    await other.close();
    return device;
  }));
  const self = await setupBrowser(page, owner);
  const devices = [self, ...others];
  const members = [
    { ...owner, role: "owner", status: "accepted", joinedSequence: "0", receives: true },
    { ...bob, role: "member", status: "accepted", joinedSequence: "0", receives: true },
    { ...carol, role: "member", status: "accepted", joinedSequence: "0", receives: true },
  ];
  const state = {
    sent: undefined as EncryptedMessage | undefined,
    roleChanges: [] as unknown[],
    created: undefined as unknown,
  };
  const system = {
    id: createdEvent, kind: "system", senderId: owner.id, senderDeviceId: self.id, version: 0, iv: "", ciphertext: "", signature: "",
    envelope: null, sequence: "1", createdAt, editedAt: null, reactions: [], votes: [], readBy: [],
    system: { type: "created", actorId: owner.id, targetIds: [bob.id, carol.id], name: "Crew" },
  };
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: 0, requests: 0 } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({
    json: { conversations: [{ id: groupId, kind: "group", name: "Crew", role: "owner", peer: null, members, inviteStatus: "accepted", invitedBy: null, lastMessageAt: createdAt }] },
  }));
  await page.route(`**/api/dms/conversations/${groupId}?*`, (route) => route.fulfill({
    json: { kind: "group", name: "Crew", inviteStatus: "accepted", invitedBy: null, members, devices },
  }));
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => {
    const after = BigInt(new URL(route.request().url()).searchParams.get("after") ?? "0");
    const mine = state.sent && {
      ...state.sent, kind: "user", system: null, senderId: owner.id, envelope: state.sent.envelopes[self.id], sequence: "2", createdAt,
      readBy: [{ userId: bob.id, readAt: createdAt }],
    };
    const all = [system, ...(mine ? [mine] : [])];
    return route.fulfill({ json: { messages: all.filter(({ sequence }) => BigInt(sequence) > after), more: false } });
  });
  await page.route(`**/api/dms/conversations/${groupId}/messages`, (route) => {
    state.sent = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });
  await page.route(`**/api/dms/conversations/${groupId}/read`, (route) => route.fulfill({ status: 204 }));
  await page.route(`**/api/dms/conversations/${groupId}/members/*/role`, (route) => {
    state.roleChanges.push({ body: route.request().postDataJSON(), signed: !!route.request().headers()["x-dm-signature"] });
    return route.fulfill({ status: 204 });
  });
  return { state, devices };
}

test("a group chat shows its members, system events, receipts and message info", async ({ page, browser }) => {
  const { state, devices } = await groupChat(page, browser);
  let live: import("@playwright/test").WebSocketRoute | undefined;
  await page.routeWebSocket("**/api/dms/live", (socket) => {
    live = socket;
    socket.send(JSON.stringify({ type: "ready" }));
  });
  await page.goto("/messages");
  const row = page.getByRole("link", { name: /Crew/ });
  await expect(row).toBeVisible();
  await expect(row.getByText("3 people")).toBeVisible();
  const stack = row.getByRole("img", { name: "2 people" });
  await expect(stack).toHaveAttribute("data-slot", "group-avatar");
  await expect(stack.locator("[data-slot=avatar]")).toHaveCount(2);
  await expect(stack.locator("[data-slot=group-avatar-empty]")).toHaveCount(0);

  await row.click();
  await expect(page.getByText("You created “Crew” with Bob and Carol")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeFocused();
  for (const user of [bob, carol]) live!.send(JSON.stringify({ type: "typing", id: groupId, userId: user.id }));
  await expect(page.getByRole("status").filter({ hasText: "Bob and Carol are typing" })).toBeAttached();
  await expect(page.getByRole("img", { name: "2 people" }).last()).toBeVisible();
  const composer = page.getByRole("textbox", { name: "Message" });
  await composer.fill("Hello crew");
  await composer.press("Enter");
  await expect.poll(() => state.sent && Object.keys(state.sent.envelopes).sort()).toEqual(devices.map(({ id }) => id).sort());

  const message = page.locator("[data-message-id]").filter({ hasText: "Hello crew" });
  await expect(message.getByRole("group", { name: "Seen by Bob" })).toBeVisible();
  // The marker shares the message's last line instead of adding a row under it.
  const body = (await message.locator("[data-message-body]").first().boundingBox())!;
  const marker = (await message.getByRole("group", { name: "Seen by Bob" }).boundingBox())!;
  expect(marker.y < body.y + body.height && marker.y + marker.height > body.y).toBe(true);
  await message.hover();
  await message.getByRole("button", { name: "Message info" }).click();
  const info = page.getByRole("dialog", { name: "Message info" });
  await expect(info.getByRole("region", { name: "Read by" })).toContainText("Bob");
  await expect(info.getByRole("region", { name: "Not read yet" })).toContainText("Carol");
  await page.keyboard.press("Escape");
  await composer.fill("ping @bob and @nobody");
  await composer.press("Enter");
  const ping = page.locator("[data-message-id]").filter({ hasText: "ping" });
  await expect(ping.getByRole("link", { name: "@bob" })).toHaveClass(/mention/);
  await expect(ping.getByRole("link", { name: "@nobody" })).toHaveCount(0);
});

test("opening a group offers its history to the other members' devices", async ({ page, browser }) => {
  const { devices } = await groupChat(page, browser);
  const asked: string[] = [];
  await page.route(`**/api/dms/conversations/${groupId}/devices/*/backfill?*`, (route) => {
    asked.push(new URL(route.request().url()).pathname.split("/").at(-2)!);
    return route.fulfill({ json: { messages: [], more: false } });
  });
  await page.goto(`/messages/${groupId}`);
  await expect(page.getByText("You created “Crew” with Bob and Carol")).toBeVisible();
  await expect.poll(() => [...asked].sort()).toEqual(devices.slice(1).map(({ id }) => id).sort());
});

test("people who left keep their name on system events and their messages", async ({ page, browser }) => {
  const { devices } = await groupChat(page, browser);
  const remaining = [
    { ...owner, role: "owner", status: "accepted", joinedSequence: "0", receives: true },
    { ...bob, role: "member", status: "accepted", joinedSequence: "0", receives: true },
  ];
  await page.route(`**/api/dms/conversations/${groupId}?*`, (route) => route.fulfill({
    json: { kind: "group", name: "Crew", inviteStatus: "accepted", invitedBy: null, members: remaining, former: [carol], devices },
  }));
  const event = (id: string, sequence: string, system: object) => ({
    id, kind: "system", senderId: owner.id, senderDeviceId: devices[0]!.id, version: 0, iv: "", ciphertext: "", signature: "",
    envelope: null, sequence, createdAt, editedAt: null, reactions: [], votes: [], readBy: [], system,
  });
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => route.fulfill({ json: { more: false, messages: [
    event(createdEvent, "1", { type: "created", actorId: owner.id, targetIds: [bob.id, carol.id], name: "Crew" }),
    event("77777777-7777-4777-8777-777777777777", "2", { type: "left", actorId: carol.id }),
  ] } }));
  await page.goto(`/messages/${groupId}`);
  await expect(page.getByText("You created “Crew” with Bob and Carol")).toBeVisible();
  await expect(page.getByText("Carol left the group")).toBeVisible();
  await expect(page.getByText("Someone", { exact: false })).toHaveCount(0);
});

test("group pictures are square grids and requests stay out of Unread", async ({ page }) => {
  const self = await setupBrowser(page, owner);
  const member = (user: typeof owner) => ({ ...user, role: "member", status: "accepted" });
  const group = (id: string, name: string, people: (typeof owner)[], extra = {}) => ({
    id, kind: "group", name, role: "owner", peer: null, members: [member(owner), ...people.map(member)],
    inviteStatus: "accepted", invitedBy: null, lastMessageAt: createdAt, unread: 0, ...extra,
  });
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: 3, requests: 1 } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({ json: { conversations: [
    group("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Trio", [bob, carol, dave], { unread: 1 }),
    group("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Duo", [bob, carol]),
    group("cccccccc-cccc-4ccc-8ccc-cccccccccccc", "Invite", [bob, carol], { inviteStatus: "pending", invitedBy: bob.id, unread: 2 }),
  ] } }));
  await page.goto("/messages");
  const tile = (name: string) => page.getByRole("link", { name: new RegExp(name) }).locator("[data-slot=group-avatar]");
  await expect(tile("Trio").locator("[data-slot=avatar]")).toHaveCount(3);
  await expect(tile("Trio").locator("[data-slot=group-avatar-empty]")).toHaveCount(1);
  await expect(tile("Trio").locator("[data-slot=group-avatar-empty]")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  const box = (await tile("Trio").boundingBox())!;
  expect(Math.round(box.width)).toBe(Math.round(box.height));
  await expect(tile("Duo").locator("[data-slot=group-avatar-empty]")).toHaveCount(0);

  const filters = page.getByRole("radiogroup", { name: "Filter conversations" });
  await expect(filters.getByRole("radio", { name: /Unread/ })).toContainText("1");
  await filters.getByRole("radio", { name: /Unread/ }).click();
  await expect(page.getByRole("link", { name: /Trio/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Invite/ })).toHaveCount(0);
  await filters.getByRole("radio", { name: /Requests/ }).click();
  await expect(page.getByRole("link", { name: /Invite/ })).toBeVisible();
});

test("on a phone, group info and member options stack on the conversation menu", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await groupChat(page, browser);
    await page.goto(`/messages/${groupId}`);
    await page.getByRole("button", { name: "Conversation options" }).click();
    await page.getByRole("button", { name: "Group info" }).click();
    await expect(page.getByRole("dialog", { name: "Crew" })).toBeVisible();
    // The ⋯ drawer stays open underneath, marked as having a drawer stacked on it.
    await expect(page.locator("[data-nested-drawer-open]")).toHaveCount(1);
    await page.getByRole("button", { name: "Options for Bob" }).click();
    await expect(page.getByRole("button", { name: "Make owner" })).toBeVisible();
    await expect(page.locator("[data-nested-drawer-open]")).toHaveCount(2);
  } finally {
    await context.close();
  }
});

test("on a phone, long-pressing a chat in the list opens its actions", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await groupChat(page, browser);
    await page.goto("/messages");
    const row = page.getByRole("link", { name: /Crew/ });
    const press = async () => {
      // Hold the element itself: once the drawer opens, the list behind it is hidden from role queries.
      const element = (await row.elementHandle())!;
      const box = (await element.boundingBox())!;
      const point = { pointerType: "touch", isPrimary: true, pointerId: 3, clientX: box.x + 40, clientY: box.y + 20, bubbles: true };
      await element.dispatchEvent("pointerdown", point);
      await page.waitForTimeout(550);
      await element.dispatchEvent("pointerup", point);
      await element.dispatchEvent("click", point);
    };
    await press();
    const drawer = page.getByRole("dialog", { name: "Crew" });
    await expect(drawer.getByRole("button", { name: "Group info" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Security code" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Leave group" })).toBeVisible();
    // The long-press doesn't also open the chat.
    await expect(page).toHaveURL(/\/messages$/);

    await drawer.getByRole("button", { name: "Leave group" }).click();
    await expect(page.getByRole("dialog", { name: "Leave this group?" })).toBeVisible();
    await expect(page.locator("[data-nested-drawer-open]")).toHaveCount(1);
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.keyboard.press("Escape");

    await press();
    await page.getByRole("dialog", { name: "Crew" }).first().getByRole("button", { name: "Group info" }).click();
    await expect(page.getByText("3 of 10 people")).toBeVisible();
    await expect(page.locator("[data-nested-drawer-open]")).toHaveCount(1);
    await expect(page).toHaveURL(/\/messages$/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Security code" }).click();
    await expect(page.getByRole("dialog", { name: "Security codes" })).toContainText("Bob");
    await expect(page).toHaveURL(/\/messages$/);

    // Leaving from the drawer closes the whole stack, not just the confirmation.
    let left = false;
    await page.route(`**/api/dms/conversations/${groupId}/leave`, (route) => {
      left = true;
      return route.fulfill({ status: 204 });
    });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Crew" }).getByRole("button", { name: "Leave group" }).click();
    await page.getByRole("dialog", { name: "Leave this group?" }).getByRole("button", { name: "Leave group" }).click();
    await expect.poll(() => left).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("long-pressing your message on a phone offers Info", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    const { state } = await groupChat(page, browser);
    state.sent = undefined;
    await page.goto(`/messages/${groupId}`);
    const composer = page.getByRole("textbox", { name: "Message" });
    await composer.fill("Phone hello");
    await page.getByRole("button", { name: "Send message" }).click();
    const message = page.locator("[data-message-id]").filter({ hasText: "Phone hello" });
    await expect(message.getByRole("group", { name: "Seen by Bob" })).toBeVisible();
    const box = (await message.locator("[data-message-body]").first().boundingBox())!;
    const point = { pointerType: "touch", isPrimary: true, pointerId: 7, clientX: box.x + 10, clientY: box.y + 5, bubbles: true };
    await message.dispatchEvent("pointerdown", point);
    await expect(message).toHaveAttribute("data-selected", "true");
    await message.dispatchEvent("pointerup", point);
    await message.getByRole("button", { name: "Message info" }).click();
    await expect(page.getByRole("dialog", { name: "Message info" })).toContainText("Bob");
  } finally {
    await context.close();
  }
});

test("the owner manages roles from group info with signed requests", async ({ page, browser }) => {
  const { state } = await groupChat(page, browser);
  await page.goto(`/messages/${groupId}`);
  await page.getByRole("button", { name: /Crew/ }).click();
  const info = page.getByRole("dialog", { name: "Crew" });
  const crown = info.getByRole("img", { name: "Owner" });
  await expect(crown).toBeVisible();
  await expect(crown).toHaveCSS("fill", "oklch(0.852 0.199 91.936)");
  await expect(info.getByText("Owner", { exact: true })).toHaveCount(0);
  // Leaving lives in the chat's menu and the inbox, not in this panel.
  await expect(info.getByRole("button", { name: /Leave/ })).toHaveCount(0);
  await expect(info.getByText("3 of 10 people")).toBeVisible();
  await info.getByRole("button", { name: "Options for Bob" }).click();
  await page.getByRole("menuitem", { name: "Make owner" }).click();
  await expect.poll(() => state.roleChanges).toEqual([{ body: expect.objectContaining({ role: "owner" }), signed: true }]);
});

test("closing a group from its menu or the inbox leaves it", async ({ page, browser }) => {
  await groupChat(page, browser);
  let left: { body: unknown; signed: boolean } | undefined;
  await page.route(`**/api/dms/conversations/${groupId}/leave`, (route) => {
    left = { body: route.request().postDataJSON(), signed: !!route.request().headers()["x-dm-signature"] };
    return route.fulfill({ status: 204 });
  });
  await page.goto(`/messages/${groupId}`);
  await expect(page.getByRole("link", { name: /Crew/ }).locator("..").getByRole("button", { name: "Leave group" })).toBeAttached();
  await page.getByRole("button", { name: "Conversation options" }).click();
  await expect(page.getByRole("menuitem", { name: "Close conversation" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Leave group" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Leave this group?" }).or(page.getByRole("dialog", { name: "Leave this group?" }));
  await expect(confirm).toContainText("becomes the owner at random");
  await confirm.getByRole("button", { name: "Leave group" }).click();
  await expect.poll(() => left).toEqual({ body: expect.objectContaining({ deviceId: expect.any(String) }), signed: true });
  await expect(page).toHaveURL(/\/messages$/);
});

test("starting a group picks people, counts toward ten and creates it", async ({ page }) => {
  const self = await setupBrowser(page, owner);
  let created: { handles: string[]; name: string | null; deviceId: string } | undefined;
  await page.route("**/api/dms/devices", (route) => route.fulfill({ json: { devices: [self] } }));
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/unread", (route) => route.fulfill({ json: { unread: 0, requests: 0 } }));
  await page.route("**/api/dms/conversations?*", (route) => route.fulfill({ json: { conversations: [] } }));
  await page.route("**/api/search?*", (route) => {
    const query = new URL(route.request().url()).searchParams.get("q") ?? "";
    const users = [bob, carol, dave].filter(({ handle }) => handle.startsWith(query)).map((user) => ({ ...user, bio: "", followerCount: 0, paint: null }));
    return route.fulfill({ json: { users, nextCursor: null } });
  });
  await page.route("**/api/dms/conversations", (route) => {
    created = route.request().postDataJSON();
    return route.fulfill({ json: { id: groupId } });
  });
  await page.goto("/messages");
  await page.getByRole("button", { name: "New message", exact: true }).first().click();
  await page.getByRole("dialog", { name: "New message" }).getByRole("button", { name: "Start a group" }).click();
  const dialog = page.getByRole("dialog", { name: "New group" });
  await dialog.getByRole("textbox", { name: "Group name" }).fill("Weekend");
  const search = dialog.getByRole("combobox", { name: "Recipient" });
  for (const handle of ["bob", "carol"]) {
    await search.fill(handle);
    await dialog.getByRole("option", { name: new RegExp(handle, "i") }).click();
  }
  await expect(dialog.getByLabel("3 of 10 people")).toBeVisible();
  await dialog.getByRole("button", { name: "Create group" }).click();
  await expect.poll(() => created).toEqual({ handles: ["bob", "carol"], name: "Weekend", deviceId: self.id });
  await expect(page).toHaveURL(new RegExp(`/messages/${groupId}$`));
});

test("read receipts can be turned off in settings", async ({ page }) => {
  await setupBrowser(page, owner);
  let saved: unknown;
  await page.route("**/api/dms/preferences", (route) => route.fulfill({ json: { enabled: true, readReceipts: true } }));
  await page.route("**/api/dms/preferences/read-receipts", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });
  await page.goto("/settings/account");
  await page.getByRole("button", { name: "Privacy and safety" }).click();
  const toggle = page.getByRole("switch", { name: "Read receipts" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect.poll(() => saved).toEqual({ enabled: false });
  await expect(toggle).not.toBeChecked();
});

test("a changed security code shows a note in the chat and doesn't block sending", async ({ page, browser }) => {
  const other = await browser.newPage();
  const oldBob = await setupBrowser(other, bob);
  await other.close();
  const { state, devices } = await groupChat(page, browser);
  // This browser saw Bob's earlier code before he reset his chat identity.
  await page.evaluate(async ({ modulePath, ownerId, root }) => {
    const { trustedRoot }: typeof import("../src/features/dms/dm-storage") = await import(modulePath);
    await trustedRoot(ownerId, root, true);
  }, { modulePath: "/src/features/dms/dm-storage.ts", ownerId: owner.id, root: oldBob });
  await page.route(`**/api/dms/conversations/${groupId}/messages?*`, (route) => route.fulfill({ json: { more: false, messages: [{
    id: "88888888-8888-4888-8888-888888888888", kind: "system", senderId: bob.id, senderDeviceId: devices[1]!.id, version: 0, iv: "", ciphertext: "",
    signature: "", envelope: null, sequence: "1", createdAt, editedAt: null, reactions: [], votes: [], readBy: [],
    system: { type: "identity_changed", actorId: bob.id },
  }, {
    id: "99999999-9999-4999-8999-999999999999", kind: "system", senderId: carol.id, senderDeviceId: devices[2]!.id, version: 0, iv: "", ciphertext: "",
    signature: "", envelope: null, sequence: "2", createdAt, editedAt: null, reactions: [], votes: [], readBy: [],
    system: { type: "identity_changed", actorId: carol.id },
  }] } }));
  await page.goto(`/messages/${groupId}`);

  const note = page.getByRole("button", { name: "Bob’s security code changed. Tap to view." });
  await expect(note).toBeVisible();
  await expect(page.getByText("could not be verified")).toHaveCount(0);
  await note.click();
  await expect(page.getByText("Compare this security code with @bob outside this app.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Confirm/ })).toHaveCount(0);
  // Each note opens the code of the person it's about.
  await page.getByRole("button", { name: "Carol’s security code changed. Tap to view." }).click();
  await expect(page.getByText("Compare this security code with @carol outside this app.")).toBeVisible();

  const composer = page.getByRole("textbox", { name: "Message" });
  await composer.fill("Still here");
  await composer.press("Enter");
  await expect.poll(() => state.sent && Object.keys(state.sent.envelopes).sort()).toEqual(devices.map(({ id }) => id).sort());
});
