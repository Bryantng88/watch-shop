import {recordChatActivity} from "../../src/domains/internal-chat/server/chat-presence.service";
import {setChatTyping} from "../../src/domains/internal-chat/server/chat-typing.service";
import {queueExpiredChatDrafts,drainChatStorageDeletions} from "../../src/domains/internal-chat/server/chat-storage.service";
import {chatHistoryItems} from "../../src/domains/internal-chat/server/chat-history.service";
import { createChatGroup, updateChatGroup } from "../../src/domains/internal-chat/server/chat-group.service";
import sharp from "sharp";
import { mediaStorage } from "../../src/domains/media/storage";
import {
  uploadChatFile,
  readChatFile,
  removeChatFile,
} from "../../src/domains/internal-chat/server/chat-files.service";
import {
  checkChatOrigin,
  boundedChatBody,
} from "../../src/domains/internal-chat/server/chat-http";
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
  ChatError,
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
          personalStorageQuotaBytes:BigInt(64*1024*1024),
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
  const observedAt=new Date(Date.now()-120000),messageCount=await prisma.internalChatMessage.count(),readCount=await prisma.internalChatState.count();
  await recordChatActivity(prisma,a,observedAt);
  await recordChatActivity(prisma,a,new Date(observedAt.getTime()+30000));
  assert.equal((await prisma.user.findUniqueOrThrow({where:{id:a.id}})).lastActiveAt?.toISOString(),observedAt.toISOString(),"activity writes are throttled across devices");
  const later=new Date(observedAt.getTime()+61000);await recordChatActivity(prisma,a,later);
  assert.equal(await prisma.internalChatMessage.count(),messageCount);assert.equal(await prisma.internalChatState.count(),readCount,"activity does not acknowledge messages");
  await assert.rejects(recordChatActivity(prisma,disabled));await assert.rejects(recordChatActivity(prisma,external));
  const [bootA, bootB] = await Promise.all([
    chat.chatBootstrap(a),
    chat.chatBootstrap(b),
  ]);
  assert.equal(bootB.people.find(person=>person.id===a.id)?.lastActiveAt,later.toISOString());
  assert.equal(bootA.people.find(person=>person.id===b.id)?.lastActiveAt,null,"unknown activity is not fabricated");
  const common = bootA.conversations.find((c) => c.kind === "COMMON")!.id;
  assert.equal(
    common,
    bootB.conversations.find((c) => c.kind === "COMMON")!.id,
  );
  // Typing is scoped presence, never a message or a read acknowledgement.
  const typingGroup=await createChatGroup({requestId:randomUUID(),name:"Typing fixture",memberIds:[a.id,b.id]},observer);
  const firstTyping=randomUUID(),otherDevice=randomUUID();
  const beforeTyping=await prisma.internalChatMessage.count({where:{conversationId:typingGroup.id}});
  await setChatTyping(typingGroup.id,firstTyping,true,a);
  assert.equal((await chat.chatMessages(typingGroup.id,a)).typing!.length,0,"self typing stays hidden");
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing![0].userId,a.id);
  assert.equal(await prisma.internalChatMessage.count({where:{conversationId:typingGroup.id}}),beforeTyping);
  const presence=await prisma.internalChatState.findUniqueOrThrow({where:{conversationId_userId:{conversationId:typingGroup.id,userId:a.id}}});
  assert.equal(presence.lastReadAt,null);assert.ok(presence.typingUntil!.getTime()<=Date.now()+8000);
  await setChatTyping(typingGroup.id,otherDevice,true,a);await setChatTyping(typingGroup.id,firstTyping,false,a);
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,1,"a stale stop cannot clear another device");
  await setChatTyping(typingGroup.id,otherDevice,false,a);assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,0);
  await setChatTyping(typingGroup.id,firstTyping,true,a);
  await prisma.internalChatState.update({where:{conversationId_userId:{conversationId:typingGroup.id,userId:a.id}},data:{typingUntil:new Date(Date.now()-1)}});
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,0,"expired presence is never returned");
  await setChatTyping(typingGroup.id,firstTyping,true,a);await chat.sendChat(input(typingGroup.id),a);
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,0,"sending clears presence");
  await setChatTyping(typingGroup.id,firstTyping,true,a);
  const typingSettings=(await chat.chatBootstrap(observer)).managedGroups!.find(group=>group.id===typingGroup.id)!;
  await updateChatGroup({conversationId:typingGroup.id,name:typingSettings.name,memberIds:[b.id,observer.id],version:typingSettings.version},observer);
  await assert.rejects(setChatTyping(typingGroup.id,firstTyping,true,a));
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,0,"removed typers disappear immediately");
  const removedSettings=(await chat.chatBootstrap(observer)).managedGroups!.find(group=>group.id===typingGroup.id)!;
  await updateChatGroup({conversationId:typingGroup.id,name:removedSettings.name,memberIds:[a.id,b.id,observer.id],version:removedSettings.version},observer);
  assert.equal((await chat.chatMessages(typingGroup.id,b)).typing!.length,0,"old typing does not survive rejoin");
  const typingDirect=await chat.openDirectChat(b.id,a);
  await setChatTyping(typingDirect.id,firstTyping,true,a);assert.equal((await chat.chatMessages(typingDirect.id,b)).typing!.length,1);
  await assert.rejects(setChatTyping(typingDirect.id,randomUUID(),true,observer),"admin cannot type in someone else's direct chat");
  await setChatTyping(typingDirect.id,firstTyping,false,a);
  assert.throws(()=>chatCommand.parse({action:"typing",conversationId:typingGroup.id,sessionId:firstTyping,active:true,body:"draft content must never be accepted"}));
  const vaultA=bootA.conversations.find(c=>c.isVault)!;
  const vaultB=bootB.conversations.find(c=>c.isVault)!;
  assert.ok(vaultA&&vaultB&&vaultA.id!==vaultB.id,"each staff account owns a distinct private vault thread");
  assert.equal((await chat.chatBootstrap(a)).conversations.find(c=>c.isVault)!.id,vaultA.id,"vault creation is idempotent");
  await assert.rejects(chat.chatMessages(vaultA.id,b));
  await assert.rejects(chat.chatMessages(vaultA.id,observer),"admin management does not grant private-vault access");
  assert.equal(bootB.conversations.some(c=>c.id===vaultA.id),false);
  const vaultNote=input(vaultA.id,"Ghi chú riêng");
  const savedVaultNote=await chat.sendChat(vaultNote,a);
  assert.equal((await chat.sendChat(vaultNote,a)).id,savedVaultNote.id,"vault notes preserve send idempotency");
  assert.equal(await prisma.internalChatBenInvocation.count({where:{sourceMessageId:savedVaultNote.id}}),1,"plain vault message queues Ben exactly once across retries");
  assert.ok((await chat.chatMessages(vaultA.id,a)).items.some(m=>m.body==="Ghi chú riêng"));
  await assert.rejects(chat.sendChat({...input(vaultA.id),mentions:[b.id]},a));
  await assert.rejects(chat.sendChat({...input(vaultA.id),references:[{type:"WATCH",id:"not-a-watch"}]},a));
  await assert.rejects(chat.sendChat(input(vaultA.id,"Busy turn"),a),error=>(error as {status:number}).status===409,"a second vault turn waits for the pending reply");
  // This transport-only suite does not run the worker; finish each isolated fixture before the next send case.
  await prisma.internalChatBenInvocation.updateMany({where:{sourceMessageId:savedVaultNote.id},data:{status:"CANCELLED"}});
  const vaultBen=await chat.sendChat(input(vaultA.id,"@Ben Tóm tắt ghi chú này"),a);
  assert.ok(await prisma.internalChatBenInvocation.findUnique({where:{sourceMessageId:vaultBen.id}}),"@Ben enters the existing durable dispatch queue");
  await prisma.internalChatBenInvocation.updateMany({where:{sourceMessageId:vaultBen.id},data:{status:"CANCELLED"}});
  await assert.rejects(prisma.internalChatConversation.create({data:{key:"VAULT:"+observer.id,kind:"DIRECT",createdByUserId:a.id,firstUserId:observer.id,secondUserId:observer.id}}),"database identity binds creator and vault owner");
  const pairs = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      chat.openDirectChat(i % 2 ? a.id : b.id, i % 2 ? b : a),
    ),
  );
  await assert.rejects(createChatGroup({requestId:randomUUID(),name:"Private team",memberIds:[b.id]},a));
  await prisma.user.update({where:{id:a.id},data:{chatGroupManage:true}});
  const creation={requestId:randomUUID(),name:"Private team",memberIds:[b.id]};
  const team=await createChatGroup(creation,a);
  assert.equal((await createChatGroup(creation,a)).id,team.id);
  assert.ok((await chat.chatBootstrap(b)).conversations.some(c=>c.id===team.id));
  await assert.rejects(updateChatGroup({conversationId:team.id,name:"Hijack",memberIds:[a.id,b.id],version:0},b));
  await assert.rejects(chat.chatMessages(team.id,observer),"Admin management never grants content access");
  await updateChatGroup({conversationId:team.id,name:"Managed by Admin",memberIds:[a.id,b.id],version:0},observer);
  await assert.rejects(chat.chatMessages(team.id,observer));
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
  await prisma.user.update({where:{id:a.id},data:{lastActiveAt:null}});
  const sendObserved=Date.now();
  const copies = await Promise.all(
    Array.from({ length: 5 }, () => chat.sendChat(send, a)),
  );
  assert.ok(copies.every((m) => m.id === copies[0].id));
  assert.ok((await prisma.user.findUniqueOrThrow({where:{id:a.id}})).lastActiveAt!.getTime()>=sendObserved,"accepted sends record confirmed activity without a separate heartbeat");
  const directPreview=(await chat.chatBootstrap(b)).conversations.find(c=>c.id===direct)!.lastMessage!;
  assert.equal(directPreview.senderId,a.id);assert.equal(directPreview.senderName,users[0].name);assert.equal(directPreview.isBen,false);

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
    (note.metadata as { route: string }).route.startsWith("/admin/personal-work?chat="),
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
  assert.equal((await chat.chatBootstrap(a)).conversations.find(c=>c.id===direct)!.lastMessage!.seenByOtherAt,undefined,"unread direct preview keeps its time");
  const second = await chat.sendChat(input(direct, "Second"), a);
  await prisma.user.update({where:{id:b.id},data:{lastActiveAt:null}});
  const readObserved=Date.now();
  await Promise.all([
    chat.markChatRead(direct, second.id, b),
    chat.markChatRead(direct, copies[0].id, b),
  ]);
  const state = await prisma.internalChatState.findUniqueOrThrow({
    where: { conversationId_userId: { conversationId: direct, userId: b.id } },
  });
  assert.equal(String(state.lastReadSequence), second.sequence);
  assert.ok((await prisma.user.findUniqueOrThrow({where:{id:b.id}})).lastActiveAt!.getTime()>=readObserved,"confirmed reads update the same activity record");
  receipts = await chat.chatReceipts(direct, copies[0].id, a);
  assert.equal(receipts.find((r) => r.person.id === b.id)?.seen, true);
  const [senderRoster,recipientRoster,latestReceipts]=await Promise.all([chat.chatBootstrap(a),chat.chatBootstrap(b),chat.chatReceipts(direct,second.id,a)]);
  assert.equal(senderRoster.conversations.find(c=>c.id===direct)!.lastMessage!.id,second.id);
  assert.equal(senderRoster.conversations.find(c=>c.id===direct)!.lastMessage!.seenByOtherAt,latestReceipts.find(row=>row.person.id===b.id)!.readAt,"roster uses the canonical recipient read timestamp");
  assert.equal(recipientRoster.conversations.find(c=>c.id===direct)!.lastMessage!.seenByOtherAt,undefined,"incoming preview keeps its time");
  assert.equal(senderRoster.conversations.find(c=>c.id===common)!.lastMessage!.seenByOtherAt,undefined,"group preview keeps its time");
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
  assert.equal((await chat.chatBootstrap(a)).conversations.find(c=>c.id===direct)!.lastMessage!.seenByOtherAt,undefined,"new outgoing preview clears the previous read timestamp");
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

  // Reference labels and links are resolved for each viewer, never inherited from the sender.
  const work = await prisma.taskItem.create({
    data: { title: "Private work title", personalOwnerUserId: a.id },
  });
  assert.equal(
    (await resolveChatReference(prisma, { type: "WORK", id: work.id }, a))
      .title,
    work.title,
  );
  const referenceInput = {
    ...input(direct),
    references: [{ type: "WORK" as const, id: work.id }],
  };
  const referenceMessage = await chat.sendChat(referenceInput, a);
  let received = (await chat.chatMessages(direct, b)).items.find(
    (m) => m.id === referenceMessage.id,
  )!;
  assert.equal(received.references[0].available, false);
  assert.equal(received.references[0].href, null);
  assert.notEqual(received.references[0].title, work.title);
  await prisma.personalTaskShare.create({
    data: { taskItemId: work.id, userId: b.id, sharedByUserId: a.id },
  });
  received = (await chat.chatMessages(direct, b)).items.find(
    (m) => m.id === referenceMessage.id,
  )!;
  assert.equal(received.references[0].title, work.title);
  await prisma.personalTaskShare.deleteMany({
    where: { taskItemId: work.id, userId: b.id },
  });
  assert.equal(
    (await chat.chatMessages(direct, b)).items.find(
      (m) => m.id === referenceMessage.id,
    )!.references[0].available,
    false,
  );

  await prisma.taskItem.delete({ where: { id: work.id } });
  assert.equal(
    (await chat.sendChat(referenceInput, a)).id,
    referenceMessage.id,
    "A committed retry still acknowledges its original message after its reference disappears",
  );
  await assert.rejects(
    chat.sendChat({ ...referenceInput, requestId: randomUUID() }, a),
  );

  // Exercise the actual file service with an in-memory storage port; no S3 or operational media writes.
  const storageMethods = {
    write: mediaStorage.write,
    stat: mediaStorage.stat,
    read: mediaStorage.read,
    delete: mediaStorage.delete,
  };
  const stored = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const sentinel = "media/watch/operational-sentinel";
  stored.set(sentinel, {
    bytes: new Uint8Array([7, 8, 9]),
    contentType: "image/jpeg",
  });
  mediaStorage.write = async (file) => {
    assert.ok(file.key.startsWith("media/work/internal-chat/")||file.key.startsWith("media/work/personal-vault/"));
    stored.set(file.key, {
      bytes: new Uint8Array(file.bytes),
      contentType: file.contentType || "application/octet-stream",
    });
    return {
      key: file.key,
      sizeBytes: file.bytes.length,
      contentType: file.contentType || null,
      etag: null,
    };
  };
  mediaStorage.stat = async (key) => {
    const file = stored.get(key);
    return file
      ? {
          key,
          sizeBytes: file.bytes.length,
          contentType: file.contentType,
          etag: null,
        }
      : null;
  };
  mediaStorage.read = async (key) => {
    const file = stored.get(key);
    assert.ok(file);
    return {
      key,
      bytes: file.bytes,
      sizeBytes: file.bytes.length,
      contentType: file.contentType,
      etag: null,
    };
  };
  mediaStorage.delete = async (key) => {
    assert.ok(key.startsWith("media/work/internal-chat/"));
    stored.delete(key);
  };
  try {
    const bytes = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "#245578" },
    })
      .png()
      .toBuffer();
    const file = {
      id: randomUUID(),
      name: "original.png",
      mimeType: "image/png",
      bytes,
    };
    const vaultFile=await uploadChatFile(vaultA.id,a,{...file,id:randomUUID()});
    const vaultFileMessage=await chat.sendChat({...input(vaultA.id,"@Ben Xem ảnh này"),attachmentIds:[vaultFile.id]},a);
    assert.ok((await chat.chatMessages(vaultA.id,a)).items.find(m=>m.id===vaultFileMessage.id)?.attachments.some(f=>f.id===vaultFile.id));
    assert.ok(await prisma.personalVaultFile.findFirst({where:{id:vaultFile.id,userId:a.id,ready:true}}),"chat uploads remain in the durable personal vault");
    await assert.rejects(readChatFile(vaultFile.id,b));
    await assert.rejects(readChatFile(vaultFile.id,observer));
    const uploaded = await uploadChatFile(direct, a, file);
    assert.equal((await uploadChatFile(direct, a, file)).id, uploaded.id);
    await assert.rejects(
      uploadChatFile(direct, observer, { ...file, id: randomUUID() }),
    );
    await assert.rejects(
      uploadChatFile(direct, a, {
        ...file,
        id: randomUUID(),
        mimeType: "image/jpeg",
      }),
    );
    await assert.rejects(readChatFile(uploaded.id, b));
    await assert.rejects(removeChatFile(uploaded.id, b));
    await chat.sendChat({ ...input(direct), attachmentIds: [uploaded.id] }, a);
    const downloaded = await readChatFile(uploaded.id, b);
    const normalized = await sharp(downloaded.stored.bytes).metadata();
    assert.equal(downloaded.row.mimeType,"image/webp");
    assert.equal(normalized.format,"webp");
    assert.equal(normalized.exif,undefined);
    assert.equal(normalized.width,32);
    assert.equal(normalized.height,32);
    await assert.rejects(readChatFile(uploaded.id, observer));
    await assert.rejects(removeChatFile(uploaded.id, a));
    const discard = await uploadChatFile(direct, a, {
      ...file,
      id: randomUUID(),
    });
    await removeChatFile(discard.id, a);
    await drainChatStorageDeletions(prisma,mediaStorage);
    assert.equal(
      await prisma.internalChatAttachment.findUnique({
        where: { id: discard.id },
      }),
      null,
    );
    const racing = await uploadChatFile(direct, a, {
      ...file,
      id: randomUUID(),
    });
    await Promise.allSettled([
      chat.sendChat({ ...input(direct), attachmentIds: [racing.id] }, a),
      removeChatFile(racing.id, a),
    ]);
    const remaining = await prisma.internalChatAttachment.findUnique({
      where: { id: racing.id },
    });
    if (remaining?.messageId)
      assert.ok(
        stored.has(remaining.fileKey),
        "A sent attachment must survive concurrent draft removal",
      );
    const stale=await uploadChatFile(direct,a,{...file,id:randomUUID()});
    await prisma.internalChatAttachment.update({where:{id:stale.id},data:{createdAt:new Date(Date.now()-8*86400000)}});
    const queued=await queueExpiredChatDrafts(prisma);assert.ok(queued.queued>=1);
    const realDelete=mediaStorage.delete;mediaStorage.delete=async()=>{throw new Error("simulated storage outage");};
    assert.ok((await drainChatStorageDeletions(prisma,mediaStorage)).failed>=1);
    assert.ok(await prisma.internalChatAttachment.findUnique({where:{id:stale.id}}),"failed object deletion retains metadata for retry");
    mediaStorage.delete=realDelete;
    await drainChatStorageDeletions(prisma,mediaStorage,100,new Date(Date.now()+86400000));
    assert.equal(await prisma.internalChatAttachment.findUnique({where:{id:stale.id}}),null);
    assert.ok((await readChatFile(uploaded.id,b)).stored.bytes.length>0,"sent files survive draft retention");
    assert.deepEqual(Array.from(stored.get(sentinel)!.bytes), [7, 8, 9]);
  } finally {
    Object.assign(mediaStorage, storageMethods);
  }
  checkChatOrigin(
    new Request("https://vintic.test/api/admin/internal-chat", {
      headers: { origin: "https://vintic.test" },
    }),
  );
  assert.throws(() =>
    checkChatOrigin(
      new Request("https://vintic.test/api/admin/internal-chat", {
        headers: { origin: "https://evil.test" },
      }),
    ),
  );
  assert.throws(() =>
    checkChatOrigin(new Request("https://vintic.test/api/admin/internal-chat")),
  );
  await assert.rejects(
    boundedChatBody(
      new Request("https://vintic.test/api/admin/internal-chat", {
        method: "POST",
        body: "abcdef",
      }),
      3,
    ),
  );
  await prisma.user.update({ where: { id: b.id }, data: { isActive: false } });
  assert.equal(
    (await chat.chatBootstrap(a)).conversations.find((c) => c.id === direct)!
      .other!.active,
    false,
  );
  assert.ok(
    (await chat.chatMessages(direct, a)).items.length > 0,
    "Remaining participant retains read-only history",
  );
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
  const adminBoot = await chat.chatBootstrap(observer);
  const settings = adminBoot.managedGroup!;
  assert.ok(settings && settings.memberIds.includes(a.id));
  await assert.rejects(updateChatGroup({conversationId:common,name:"Đội Vintic",memberIds:[a.id,observer.id],version:settings.version},a), (error:unknown)=>error instanceof ChatError&&error.status===403);
  await assert.rejects(updateChatGroup({conversationId:common,name:"Đội Vintic",memberIds:[a.id,observer.id],version:settings.version},{...a,roles:["ADMIN"]}), (error:unknown)=>error instanceof ChatError&&error.status===403, "stale session role never grants management");
  await updateChatGroup({conversationId:common,name:"Đội Vintic",memberIds:[observer.id],version:settings.version},observer);
  assert.equal((await chat.chatBootstrap(observer)).conversations.find(c=>c.id===common)?.name,"Đội Vintic");
  assert.equal((await chat.chatBootstrap(a)).conversations.some(c=>c.id===common),false);
  await assert.rejects(chat.chatMessages(common,a));
  await assert.rejects(chat.sendChat(input(common),a));
  assert.equal(await chatNotificationAccess(prisma,a.id,common),false);
  await assert.rejects(updateChatGroup({conversationId:common,name:"Old version",memberIds:[observer.id],version:settings.version},observer), /vừa được cập nhật/);
  const updated = (await chat.chatBootstrap(observer)).managedGroup!;
  await updateChatGroup({conversationId:common,name:"Đội Vintic",memberIds:[a.id,observer.id],version:updated.version},observer);
  assert.equal((await chat.chatMessages(common,a)).items.length,0,"rejoining starts from the new join boundary");
  await assert.rejects(chat.chatMessages(common,a,{around:inCommon.id}));
  await assert.rejects(chat.chatReceipts(common,inCommon.id,a));
  await assert.rejects(readChatFile(attachment.id,a));
  await assert.rejects(chat.sendChat({...input(common),replyToId:inCommon.id},a));
  assert.equal((await chatHistoryItems(common,a,"search","Common")).items.length,0);
  assert.equal((await chatHistoryItems(common,a,"files","")).items.length,0);
  const afterRejoin=await chat.sendChat(input(common,"Visible after rejoin"),observer);
  assert.ok((await chat.chatMessages(common,a)).items.some(m=>m.id===afterRejoin.id));
  assert.equal((await chat.chatReceipts(common,inCommon.id,observer)).some(r=>r.person.id===b.id),true,"old recipients are preserved independently of membership changes");
  const restrictedNote=await prisma.notification.findFirst({where:{userId:a.id,metadata:{path:["chatMessageId"],equals:inCommon.id}}});
  if(restrictedNote)assert.equal(await chatPushPresentation(prisma,a.id,restrictedNote),null,"old notification cannot reveal history after rejoin");
  const current=(await chat.chatBootstrap(observer)).managedGroup!;
  await updateChatGroup({conversationId:common,name:current.name,memberIds:[a.id,observer.id],historyByUser:{[a.id]:"FULL"},version:current.version},observer);
  assert.ok((await chat.chatMessages(common,a,{around:inCommon.id})).items.some(m=>m.id===inCommon.id),"explicit full-history grant restores earlier access");
  const lateUser=await prisma.user.create({data:{name:"Late member",isActive:true,roles:{connect:{id:role.id}}}});
  const late={id:lateUser.id,roles:[],permissions:["TASK_VIEW"]};
  assert.equal((await chat.chatBootstrap(late)).conversations.some(c=>c.id===common),false,"new accounts are not automatically enrolled");
  const beforeLate=(await chat.chatBootstrap(observer)).managedGroup!;
  await updateChatGroup({conversationId:common,name:beforeLate.name,memberIds:[a.id,observer.id,late.id],version:beforeLate.version},observer);
  assert.equal((await chat.chatBootstrap(late)).conversations.find(c=>c.id===common)?.lastMessage,null);
  assert.equal((await chat.chatMessages(common,late)).items.length,0);
  const grant=(await chat.chatBootstrap(observer)).managedGroup!;
  await updateChatGroup({conversationId:common,name:grant.name,memberIds:[a.id,observer.id,late.id],historyByUser:{[late.id]:"FULL"},version:grant.version},observer);
  assert.equal((await chat.chatReceipts(common,inCommon.id,late)).some(r=>r.person.id===late.id),false,"new members do not appear as recipients of old messages");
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
