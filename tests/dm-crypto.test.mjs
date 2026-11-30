import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  RecoveryFileError, decryptMessage, encryptMessage, envelopeBinding, exportRecovery, importRecovery, fingerprint, formatCode, generateDevice, pairingCode,
  rewrapEnvelope, signApproval, signRevocation, verifyDirectory,
} from "../src/features/dms/dm-crypto.ts";

function registration(device) {
  const { id, userId, encryptionKey, signingKey, proof } = device;
  return { id, userId, encryptionKey, signingKey, proof, root: false, generation: 1, approvedBy: null, approval: null, revokedAt: null, revokedBy: null, revocation: null };
}

test("ciphertext opens only on addressed devices and authenticates its sender and conversation", async () => {
  const [sender, recipient, unverified] = await Promise.all([
    generateDevice(randomUUID()), generateDevice(randomUUID()), generateDevice(randomUUID()),
  ]);
  const ownSecondDevice = await generateDevice(sender.userId);
  const id = randomUUID();
  const text = "Grüße 👋\nSecond line";
  const encrypted = await encryptMessage(id, randomUUID(), sender, [sender, ownSecondDevice, recipient], text);
  assert.equal(JSON.stringify(encrypted).includes("Second line"), false);
  assert.equal(Object.hasOwn(encrypted.envelopes, unverified.id), false);
  for (const device of [sender, ownSecondDevice, recipient]) {
    const message = { ...encrypted, senderId: sender.userId, envelope: encrypted.envelopes[device.id] };
    assert.equal(await decryptMessage(id, device, sender, message), text);
  }
  const message = { ...encrypted, senderId: sender.userId, envelope: encrypted.envelopes[recipient.id] };
  await assert.rejects(decryptMessage(id, unverified, sender, message));
  await assert.rejects(decryptMessage(randomUUID(), recipient, sender, message));
  await assert.rejects(decryptMessage(id, recipient, sender, { ...message, ciphertext: message.ciphertext.replace(/^./, (c) => c === "A" ? "B" : "A") }));
  await assert.rejects(decryptMessage(id, recipient, sender, { ...message, envelope: encrypted.envelopes[sender.id] }));
  await assert.rejects(decryptMessage(id, recipient, recipient, message));
  await assert.rejects(encryptMessage(id, randomUUID(), sender, [recipient], "ü".repeat(2001)));
  assert.equal(sender.decryptionKey.extractable, false);
  assert.equal(sender.privateSigningKey.extractable, false);
});

test("a group message opens on every member device and nowhere else", async () => {
  const [alice, bob, carol, outsider] = await Promise.all([0, 1, 2, 3].map(() => generateDevice(randomUUID())));
  const [aliceTablet, bobLaptop] = await Promise.all([generateDevice(alice.userId), generateDevice(bob.userId)]);
  const members = [alice, aliceTablet, bob, bobLaptop, carol];
  const id = randomUUID();
  const encrypted = await encryptMessage(id, randomUUID(), alice, members, "Hi team");
  assert.deepEqual(Object.keys(encrypted.envelopes).sort(), members.map(({ id }) => id).sort());
  for (const device of members) {
    const message = { ...encrypted, senderId: alice.userId, envelope: encrypted.envelopes[device.id] };
    assert.equal(await decryptMessage(id, device, alice, message), "Hi team");
  }
  const leaked = { ...encrypted, senderId: alice.userId, envelope: encrypted.envelopes[carol.id] };
  await assert.rejects(decryptMessage(id, outsider, alice, leaked));
  await assert.rejects(decryptMessage(id, carol, bob, leaked));
});

test("device directories verify approval chains and signed removals", async () => {
  const userId = randomUUID();
  const [first, second, third] = await Promise.all(Array.from({ length: 3 }, () => generateDevice(userId)));
  const root = { ...registration(first), root: true };
  const pending = registration(second);
  assert.deepEqual((await verifyDirectory(userId, [pending, root])).active.map(({ id }) => id), [root.id]);
  const approved = { ...pending, approvedBy: root.id, approval: await signApproval(first, second) };
  const thirdDevice = { ...registration(third), approvedBy: second.id, approval: await signApproval(second, third) };
  const revoked = { ...root, revokedAt: new Date().toISOString(), revokedBy: third.id, revocation: await signRevocation(third, first.id) };
  const directory = await verifyDirectory(userId, [thirdDevice, approved, revoked]);
  assert.deepEqual(directory.active.map(({ id }) => id), [second.id, third.id]);
  assert.ok(directory.verified.has(first.id), "the revoked key can still authenticate historic messages");
  await assert.rejects(verifyDirectory(userId, [root, { ...approved, encryptionKey: third.encryptionKey }]));
  await assert.rejects(verifyDirectory(userId, [root, { ...approved, approvedBy: approved.id }]));
  await assert.rejects(verifyDirectory(userId, [root, { ...approved, revokedAt: new Date().toISOString() }]));

  const code = await pairingCode(root, pending);
  assert.equal(code, await pairingCode(root, approved));
  assert.equal(code, await pairingCode(root, second));
  assert.notEqual(code, await pairingCode(root, thirdDevice));
  assert.notEqual(code, await pairingCode(thirdDevice, pending));
  assert.match(formatCode(code), /^[A-F0-9]{4}( [A-F0-9]{4}){3}$/);
  assert.notEqual(await fingerprint(root), await fingerprint(thirdDevice));
});

test("an existing device can share a message with a new device of the same account only", async () => {
  const [alice, bob] = await Promise.all([generateDevice(randomUUID()), generateDevice(randomUUID())]);
  const [aliceNew, other] = await Promise.all([generateDevice(alice.userId), generateDevice(randomUUID())]);
  const conversationId = randomUUID();
  const encrypted = await encryptMessage(conversationId, randomUUID(), bob, [alice, bob], "From before the new device");
  const stored = {
    id: encrypted.id, conversationId, senderId: bob.userId, senderDeviceId: bob.id,
    version: encrypted.version, envelope: encrypted.envelopes[alice.id],
  };
  const wrapped = await rewrapEnvelope(alice, aliceNew, stored);
  const message = { ...encrypted, senderId: bob.userId, envelope: wrapped };
  assert.equal(await decryptMessage(conversationId, aliceNew, bob, message), "From before the new device");
  await assert.rejects(decryptMessage(conversationId, alice, bob, message));
  await assert.rejects(decryptMessage(conversationId, other, bob, message));
  await assert.rejects(rewrapEnvelope(alice, other, stored));
  await assert.rejects(rewrapEnvelope(alice, alice, stored));
  await assert.rejects(rewrapEnvelope(aliceNew, alice, stored));
  await assert.rejects(rewrapEnvelope(alice, aliceNew, { ...stored, conversationId: randomUUID() }));
  await assert.rejects(rewrapEnvelope(alice, aliceNew, { ...stored, version: 2 }));
});

test("the envelope upload binding is a stable hex digest of the items", async () => {
  const items = [{ messageId: "a", envelope: "x" }, { messageId: "b", envelope: "y" }];
  assert.match(await envelopeBinding(items), /^[0-9a-f]{64}$/);
  assert.equal(await envelopeBinding(items), await envelopeBinding([...items]));
  assert.notEqual(await envelopeBinding(items), await envelopeBinding([...items].reverse()));
});

test("a recovery key file restores a device that can read messages and approve a new one", async () => {
  const userId = randomUUID();
  const [first, fresh] = await Promise.all([generateDevice(userId), generateDevice(userId)]);
  const recovery = await generateDevice(userId, true);
  const sender = await generateDevice(randomUUID());
  const conversationId = randomUUID();
  const encrypted = await encryptMessage(conversationId, randomUUID(), sender, [first, recovery], "Saved by the recovery key");

  const file = await exportRecovery(recovery);
  const restored = await importRecovery(file);
  assert.equal(restored.decryptionKey.extractable, false);
  assert.equal(restored.privateSigningKey.extractable, false);
  const message = { ...encrypted, senderId: sender.userId, envelope: encrypted.envelopes[recovery.id] };
  assert.equal(await decryptMessage(conversationId, restored, sender, message), "Saved by the recovery key");

  const root = { ...registration(first), root: true };
  const approved = { ...registration(restored), approvedBy: root.id, approval: await signApproval(first, restored) };
  const replacement = { ...registration(fresh), approvedBy: restored.id, approval: await signApproval(restored, fresh) };
  const directory = await verifyDirectory(userId, [root, approved, replacement]);
  assert.deepEqual(directory.active.map(({ id }) => id).sort(), [root.id, approved.id, replacement.id].sort());

  await assert.rejects(importRecovery("not json"), RecoveryFileError);
  await assert.rejects(importRecovery(JSON.stringify({ ...JSON.parse(file), extra: true })), RecoveryFileError);
  await assert.rejects(importRecovery(JSON.stringify({ ...JSON.parse(file), proof: JSON.parse(file).proof.replace(/^./, (c) => c === "A" ? "B" : "A") })), RecoveryFileError);
  const other = JSON.parse(await exportRecovery(await generateDevice(userId, true)));
  await assert.rejects(importRecovery(JSON.stringify({ ...JSON.parse(file), encryptionPrivateKey: other.encryptionPrivateKey })), RecoveryFileError);
  await assert.rejects(importRecovery(JSON.stringify({ ...JSON.parse(file), signingPrivateKey: other.signingPrivateKey })), RecoveryFileError);
  await assert.rejects(exportRecovery(first));
});
