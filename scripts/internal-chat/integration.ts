import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../../src/server/db/client";
import * as chat from "../../src/domains/internal-chat/server/chat.service";
import {
  chatNotificationAccess,
  chatPushPresentation,
} from "../../src/domains/internal-chat/server/chat-notifications";
import {
  assertChatConversation,
  assertChatStaff,
} from "../../src/domains/internal-chat/server/chat-access";
import { resolveChatReference } from "../../src/domains/internal-chat/server/chat-references";
import { chatCommand } from "../../src/domains/internal-chat/shared/chat-input";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "");
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      /test/i.test(url.pathname),
    "Requires a disposable loopback test database",
  );
  const role = await prisma.role.create({
    data: {
      name: "CHAT_TEST_" + randomUUID(),
      permissions: {
        connectOrCreate: {
          where: { code: "TASK_VIEW" },
          create: { code: "TASK_VIEW" },
        },
      },
    },
  });
  const admin = await prisma.role.upsert({
    where: { name: "ADMIN" },
    create: { name: "ADMIN" },
    update: {},
  });
  const users = await Promise.all(
    ["Long", "Vi", "Observer", "Disabled", "External"].map((name, i) =>
      prisma.user.create({
        data: {
          name,
          isActive: i !== 3,
          roles: { connect: { id: i === 2 ? admin.id : role.id } },
        },
      }),
    ),
  );
  const actor = (i: number) => ({
    id: users[i].id,
    roles: i === 2 ? ["ADMIN"] : [],
    permissions: ["TASK_VIEW"],
  });
  await prisma.customer.create({
    data: { name: "External test", userId: users[4].id },
  });
  const [a, b, observer, disabled, external] = users.map((_, i) => actor(i));
  const input = (id: string, body = "Hello") => ({
    conversationId: id,
    requestId: randomUUID(),
    body,
    mentions: [],
    references: [],
    attachmentIds: [],
  });
  const [bootA, bootB] = await Promise.all([
    chat.chatBootstrap(a),
    chat.chatBootstrap(b),
  ]);
  const common = bootA.conversations.find((c) => c.kind === "COMMON")!.id;
  assert.equal(
    common,
    bootB.conversations.find((c) => c.kind === "COMMON")!.id,
  );
  const pairs = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      chat.openDirectChat(i % 2 ? a.id : b.id, i % 2 ? b : a),
    ),
  );
  const direct = pairs[0].id;
  assert.ok(pairs.every((p) => p.id === direct));
  await assert.rejects(chat.openDirectChat(a.id, a));
  await assert.rejects(chat.chatBootstrap(disabled));
  await assert.rejects(chat.chatBootstrap(external));
  assert.equal(
    bootA.people.some((p) => p.id === external.id || p.id === disabled.id),
    false,
  );
  for (const op of [
    () => chat.chatMessages(direct, observer),
    () => chat.sendChat(input(direct), observer),
    () => assertChatConversation(prisma, direct, observer),
    () => chat.muteChat(direct, true, observer),
  ])
    await assert.rejects(op);
  assert.equal(
    await chatNotificationAccess(prisma, observer.id, direct),
    false,
  );
  assert.equal(
    chatCommand.safeParse({ action: "group", userIds: [a.id, b.id] }).success,
    false,
  );
  await assert.rejects(
    prisma.internalChatConversation.create({
      data: { key: "fake-group", kind: "COMMON" },
    }),
  );
  const send = input(direct, "Private @Vi");
  send.mentions = [b.id];
  const copies = await Promise.all(
    Array.from({ length: 5 }, () => chat.sendChat(send, a)),
  );
  assert.ok(copies.every((m) => m.id === copies[0].id));
  assert.equal(
    await prisma.internalChatMessage.count({
      where: { senderId: a.id, requestId: send.requestId },
    }),
    1,
  );
  await assert.rejects(
    chat.sendChat({ ...send, body: "changed" }, a),
    /Mã gửi/,
  );
  assert.equal(
    await prisma.notification.count({
      where: { metadata: { path: ["chatMessageId"], equals: copies[0].id } },
    }),
    1,
  );
  const note = await prisma.notification.findFirstOrThrow({
    where: { userId: b.id, type: "INTERNAL_CHAT_MENTION" },
  });
  assert.equal(
    (note.metadata as { route: string }).route.startsWith("/admin/ben?chat="),
    true,
  );
  assert.equal(
    await prisma.notification.count({
      where: {
        userId: observer.id,
        metadata: { path: ["chatMessageId"], equals: copies[0].id },
      },
    }),
    0,
  );
  assert.ok(await chatPushPresentation(prisma, b.id, note));
  assert.equal(await chatPushPresentation(prisma, observer.id, note), null);
  await assert.rejects(
    chat.sendChat({ ...input(direct), mentions: [observer.id] }, a),
  );
  const inCommon = await chat.sendChat(input(common, "Common message"), a);
  await assert.rejects(
    chat.sendChat({ ...input(direct), replyToId: inCommon.id }, a),
  );
  await assert.rejects(chat.markChatRead(direct, inCommon.id, a));
  await assert.rejects(chat.chatReceipts(direct, copies[0].id, observer));
  let receipts = await chat.chatReceipts(direct, copies[0].id, a);
  assert.equal(receipts.find((r) => r.person.id === b.id)?.seen, false);
  const second = await chat.sendChat(input(direct, "Second"), a);
  await Promise.all([
    chat.markChatRead(direct, second.id, b),
    chat.markChatRead(direct, copies[0].id, b),
  ]);
  const state = await prisma.internalChatState.findUniqueOrThrow({
    where: { conversationId_userId: { conversationId: direct, userId: b.id } },
  });
  assert.equal(String(state.lastReadSequence), second.sequence);
  receipts = await chat.chatReceipts(direct, copies[0].id, a);
  assert.equal(receipts.find((r) => r.person.id === b.id)?.seen, true);
  assert.equal(
    (await chat.chatBootstrap(b)).conversations.find((c) => c.id === direct)
      ?.unreadCount,
    0,
  );
  assert.equal(
    (await chat.chatNotifications(b)).some((n) => n.messageId === copies[0].id),
    false,
  );
  await chat.muteChat(direct, true, b);
  const quiet = await chat.sendChat(input(direct, "Muted"), a);
  assert.equal(
    await prisma.notification.count({
      where: { metadata: { path: ["chatMessageId"], equals: quiet.id } },
    }),
    0,
  );
  assert.equal(await chatPushPresentation(prisma, b.id, note), null);
  const attachment = await prisma.internalChatAttachment.create({
    data: {
      id: randomUUID(),
      conversationId: common,
      uploaderId: a.id,
      fileKey: "media/work/internal-chat/test/" + randomUUID(),
      checksum: "test",
      name: "test.jpg",
      mimeType: "image/jpeg",
      size: 1,
      ready: true,
    },
  });
  await assert.rejects(
    chat.sendChat({ ...input(direct), attachmentIds: [attachment.id] }, a),
  );
  await assert.rejects(
    chat.sendChat({ ...input(common), attachmentIds: [attachment.id] }, b),
  );
  const attached = await chat.sendChat(
    { ...input(common), attachmentIds: [attachment.id] },
    a,
  );
  assert.equal(
    (
      await prisma.internalChatAttachment.findUniqueOrThrow({
        where: { id: attachment.id },
      })
    ).messageId,
    attached.id,
  );
  await assert.rejects(
    chat.sendChat({ ...input(common), attachmentIds: [attachment.id] }, a),
  );
  assert.equal(
    (await resolveChatReference(prisma, { type: "WATCH", id: randomUUID() }, a))
      .available,
    false,
  );
  await prisma.user.update({ where: { id: b.id }, data: { isActive: false } });
  await assert.rejects(assertChatStaff(prisma, b));
  await assert.rejects(chat.chatMessages(direct, b));
  await assert.rejects(chat.sendChat(input(direct), a));
  assert.equal(await chatNotificationAccess(prisma, b.id, direct), false);
  for (let i = 0; i < 33; i++)
    await chat.sendChat(input(common, "page " + i), a);
  const latest = await chat.chatMessages(common, a);
  assert.equal(latest.items.length, 30);
  assert.equal(latest.hasOlder, true);
  const older = await chat.chatMessages(common, a, {
    before: latest.items[0].sequence,
  });
  assert.equal(
    new Set([...latest.items, ...older.items].map((m) => m.id)).size,
    latest.items.length + older.items.length,
  );
  const historical = await chat.chatMessages(common, a, {
    around: inCommon.id,
  });
  assert.ok(historical.items.some((m) => m.id === inCommon.id));
  assert.equal(historical.hasNewer, true);
  console.log(
    "PASS PostgreSQL: additive migration, canonical room/pairs, concurrent idempotency, private ACL, mentions, exact notifications, mute, monotonic receipts, attachments, pagination and revocation",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
