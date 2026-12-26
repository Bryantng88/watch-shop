import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { benConversationContext } from "./ben-conversation-context";

function fixture(options: { floor?: bigint; selected?: string; count?: number; member?: string; vault?: boolean; permission?: boolean } = {}) {
  const room = { id: "room", kind: "COMMON", key: "COMMON:group", firstUserId: null, secondUserId: null, createdByUserId: "long", memberships: [{ id: options.member || "membership", userId: "long", leftAt: null, visibleAfterSequence: options.floor || BigInt(0) }] };
  if (options.vault) Object.assign(room, { kind: "DIRECT", key: "VAULT:long", firstUserId: "long", secondUserId: "long" });
  const rows = Array.from({ length: options.count || 3 }, (_, i) => ({ id: `m${i+1}`, sequence: BigInt(i+1), body: i === 0 ? "Đạt kiểm tra chiếc này nhé" : i === 1 ? "Kính trầy, cần tìm kính thay" : "@Ben tạo việc gấp giao Đạt", senderId: i === 1 ? "dat" : "long", sender: { name: i === 1 ? "Đạt" : "Long" }, references: i === 0 ? [{ type: "WATCH", id: "product" }] : [], replyToId: i === 1 ? "m1" : options.selected || null }));
  const source = { ...rows.at(-1)!, conversationId: "room" };
  const queries: Record<string, unknown>[] = [];
  const db = {
    user: { findFirst: async () => ({ id: "long" }) },
    internalChatConversation: { findUnique: async () => room },
    internalChatBenInvocation: { findFirst: async () => ({ requesterMembershipId: "membership", source }) },
    internalChatMessage: {
      findMany: async (q: { where: { conversationId: string; sequence: { gt: bigint; lt: bigint }; senderId: unknown }; take: number }) => { queries.push(q); assert.equal(q.where.conversationId, "room"); return rows.filter(r => r.sequence > q.where.sequence.gt && r.sequence < q.where.sequence.lt).reverse().slice(0, q.take); },
      findFirst: async (q: { where: { id: string; sequence: { gt: bigint; lt: bigint } } }) => rows.find(r => r.id === q.where.id && r.sequence > q.where.sequence.gt && r.sequence < q.where.sequence.lt) || null,
      findUnique: async () => source,
    },
    product: { findUnique: async () => ({ id: "product", title: "Seiko", watch: { id: "watch-row" }, primaryImageUrl: null, storefrontImageKey: null, productImage: [] }) },
  } as unknown as DB;
  return { db, queries, actor: { id: "long", roles: [], permissions: options.permission === false ? [] : ["PRODUCT_VIEW"] } };
}

test("Long's watch, Dat's report and current command retain identities and reply edges", async () => {
  const f = fixture();
  const result = await benConversationContext(f.db, "assistant", "request", f.actor);
  assert.equal(result?.context.untrusted, true);
  assert.deepEqual(result?.context.messages.map(m => m.senderId), ["long", "dat", "long"]);
  assert.equal(result?.context.messages[1].replyToId, "m1");
  assert.deepEqual(result?.context.messages[0].references, [{ type: "WATCH", id: "product", title: "Seiko" }]);
  assert.deepEqual(result?.scope.permissions, ["PRODUCT_VIEW"]);
});
test("bound recent messages and retain an explicit older selected message", async () => {
  const f = fixture({ count: 35, selected: "m1" });
  const result = await benConversationContext(f.db, "assistant", "request", f.actor);
  assert.equal(result?.context.truncated, true);
  assert.equal(result?.context.messages.length, 26);
  assert.equal(result?.context.messages[0].id, "m1");
});
test("current history floor excludes old references and marks missing reply unavailable", async () => {
  const f = fixture({ floor: BigInt(1), selected: "m1" });
  const result = await benConversationContext(f.db, "assistant", "request", f.actor);
  assert.equal(result?.context.selectedReplyAvailable, false);
  assert.equal(result?.context.messages.some(m => m.id === "m1"), false);
});
test("revoked reference permission removes business details", async () => {
  const f = fixture({ permission: false });
  const result = await benConversationContext(f.db, "assistant", "request", f.actor);
  assert.deepEqual(result?.context.messages[0].references, []);
  assert.deepEqual(result?.scope.permissions, []);
});
test("rejoined memberships and vaults cannot reuse this room-context path", async () => {
  for (const options of [{ member: "rejoined" }, { vault: true }]) {
    const f = fixture(options);
    assert.equal(await benConversationContext(f.db, "assistant", "request", f.actor), null);
    assert.equal(f.queries.length, 0);
  }
});
