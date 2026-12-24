import test from "node:test";
import assert from "node:assert/strict";
import {
  chatClock,
  chatIsRecentlyActive,
  chatDate,
  chatDay,
  chatFullTime,
  chatPreviewTime,
  sameChatBurst,
  chatPosition,
  chatPersonLabel,
} from "./chat-presentation";
import type { ChatMessage } from "./chat.types";
const now = new Date("2026-12-19T04:00:00Z");
test("conversation previews distinguish local today, yesterday, earlier days and years", () => {
  assert.equal(chatClock("2026-12-18T17:05:00Z"), "00:05");
  assert.equal(chatDay("2026-12-18T17:05:00Z"), "2026-12-19");
  assert.equal(chatDate("2026-12-18T17:05:00Z", now), "Hôm nay");
  assert.equal(chatDate("2026-12-18T16:59:00Z", now), "Hôm qua");
  assert.equal(chatPreviewTime("2026-12-19T03:18:00Z", now), "10:18");
  assert.equal(chatPreviewTime("2026-12-18T03:18:00Z", now), "Hôm qua");
  assert.match(chatPreviewTime("2026-12-17T03:18:00Z", now), /5/);
  assert.equal(chatPreviewTime("2026-12-10T03:18:00Z", now), "10/12");
  assert.equal(chatPreviewTime("2025-12-10T03:18:00Z", now), "10/12/2025");
  assert.match(chatFullTime("2026-12-19T03:18:00Z"), /2026/);
});
const msg = (id: string, time: string, sender = "vi") =>
  ({
    id,
    createdAt: time,
    sender: { id: sender, name: sender, avatarUrl: null, active: true },
  }) as ChatMessage;
test("time belongs to a sender burst, with day and unread boundaries", () => {
  const a = msg("a", "2026-12-19T03:00:00Z"),
    b = msg("b", "2026-12-19T03:04:59Z");
  assert.equal(sameChatBurst(a, b), true);
  assert.equal(sameChatBurst(a, b, "b"), false);
  assert.equal(
    sameChatBurst(a, { ...b, sender: { ...b.sender!, id: "long" } }),
    false,
  );
  assert.equal(sameChatBurst(a, msg("c", "2026-12-19T03:05:00Z")), false);
  assert.equal(sameChatBurst(b, a), false);
  assert.equal(
    sameChatBurst(
      msg("x", "2026-12-18T16:59:00Z"),
      msg("y", "2026-12-18T17:01:00Z"),
    ),
    false,
  );
  assert.equal(
    sameChatBurst(a, {
      ...b,
      ben: { sourceMessageId: "a", status: "COMPLETED", privateResult: true },
    }),
    false,
  );
});
test("identity uses assigned roles and keeps custom job labels", () => {
  assert.equal(chatPosition([{ name: "MEDIA" }]), "Media");
  assert.equal(chatPosition([{ name: "Kỹ thuật máy" }]), "Kỹ thuật máy");
  assert.equal(chatPosition([{ name: "MEDIA" }, { name: "MEDIA" }]), "Media");
  assert.equal(
    chatPersonLabel({ name: "Vi", position: "Media" }),
    "Vi (Media)",
  );
  assert.equal(chatPersonLabel({ name: "Vi" }), "Vi");
});

import {chatLastAccess} from "./chat-presentation";
test("last access is compact, precise to the minute and never invents activity", () => {
 const now=Date.parse("2026-12-21T05:00:00Z");
 assert.equal(chatLastAccess(null,now),"Chưa ghi nhận hoạt động");
 assert.equal(chatLastAccess("bad",now),"Chưa ghi nhận hoạt động");
 assert.equal(chatLastAccess("2026-12-21T04:59:30Z",now),"Đang hoạt động");
 assert.equal(chatLastAccess("2026-12-21T04:59:00Z",now),"Đang hoạt động");
 assert.equal(chatLastAccess("2026-12-21T04:58:30Z",now),"Hoạt động 1 phút trước");
 assert.equal(chatLastAccess("2026-12-21T04:55:00Z",now),"Hoạt động 5 phút trước");
 assert.equal(chatLastAccess("2026-12-21T03:55:00Z",now),"Hoạt động 1 giờ 5 phút trước");
 assert.equal(chatLastAccess("2026-12-21T03:00:00Z",now),"Hoạt động 2 giờ trước");
 assert.equal(chatLastAccess("2026-12-19T04:00:00Z",now),"Hoạt động 2 ngày 1 giờ trước");
 assert.equal(chatLastAccess("2026-12-22T05:00:00Z",now),"Đang hoạt động");
});
test("database role codes have friendly labels without leaking unknown codes",()=>{
 assert.equal(chatPosition([{name:"SALE"}]),"Bán hàng");
 assert.equal(chatPosition([{name:"SALE_ADMIN"}]),"Quản lý bán hàng");
 assert.equal(chatPosition([{name:"ACCESSORY_MANAGER"},{name:"SALE"}]),"Bán hàng · Phụ kiện");
 assert.equal(chatPosition([{name:"SALE"},{name:"SALES"}]),"Bán hàng");
 assert.equal(chatPosition([{name:"INTERNAL_UNKNOWN"}]),"");
});

import {chatPreviewText} from "./chat-presentation";
test("conversation previews identify self, peer and Ben independently of display names",()=>{
 const message={senderId:"owner",senderName:"Long",body:"Tin mới"};
 assert.equal(chatPreviewText(message,"owner"),"Bạn: Tin mới");
 assert.equal(chatPreviewText(message,"peer"),"Long: Tin mới");
 assert.equal(chatPreviewText({...message,senderId:null,isBen:true,senderName:"Thành viên"},"owner"),"Ben: Tin mới");
 assert.equal(chatPreviewText({...message,body:""},"owner"),"Bạn: Đã gửi nội dung đính kèm");
});

import {startsChatTimeBlock,chatTimeBlockLabel,chatDeliveryLabel} from "./chat-presentation";
test("time blocks separate a new day or a 15-minute pause without repeating every reply",()=>{
 const a=msg("a","2026-12-19T03:00:00Z");
 assert.equal(startsChatTimeBlock(undefined,a),true);
 assert.equal(startsChatTimeBlock(a,msg("b","2026-12-19T03:14:59Z","other")),false);
 assert.equal(startsChatTimeBlock(a,msg("b","2026-12-19T03:15:00Z")),true);
 assert.equal(startsChatTimeBlock(msg("a","2026-12-18T16:59:00Z"),msg("b","2026-12-18T17:01:00Z")),true);
 assert.equal(chatTimeBlockLabel("2026-12-19T03:15:00Z",now),"10:15 · Hôm nay");
 assert.equal(chatTimeBlockLabel("2026-12-18T03:15:00Z",now),"10:15 · Hôm qua");
});
test("delivery labels distinguish transport, persisted messages, actual receipts and private notes",()=>{
 const message={sequence:"1"};
 assert.equal(chatDeliveryLabel({...message,pending:true}),"Đang gửi…");
 assert.equal(chatDeliveryLabel({...message,error:"offline"}),"Gửi thất bại");
 assert.equal(chatDeliveryLabel({sequence:"0"}),"Đang gửi…");
 assert.equal(chatDeliveryLabel(message),"Đã gửi");
 assert.equal(chatDeliveryLabel(message,{seen:0,total:3}),"Đã gửi");
 assert.equal(chatDeliveryLabel(message,{seen:1,total:1}),"Đã xem");
 assert.equal(chatDeliveryLabel(message,{seen:2,total:4},{group:true}),"Đã xem 2/4");
 assert.equal(chatDeliveryLabel(message,{seen:4,total:4},{group:true}),"Đã xem 4/4");
 assert.equal(chatDeliveryLabel(message,{seen:1,total:0}),"Đã gửi");
 assert.equal(chatDeliveryLabel(message,undefined,{vault:true}),"Đã lưu");
});

import {chatObservedActivity} from "./chat-presentation";
import {chatCommand} from "./chat-input";
test("activity fallback uses only confirmed observations of the same person",()=>{
 const peer={id:"peer",name:"Đạt",active:true,avatarUrl:null};
 const incoming={...msg("peer-message","2026-12-21T04:55:00Z"),sender:peer};
 const automatic={...incoming,id:"ben",createdAt:"2026-12-21T05:00:00Z",ben:{sourceMessageId:"a",status:"COMPLETED" as const,privateResult:false}};
 const mine={...incoming,id:"mine",createdAt:"2026-12-21T05:00:00Z",sender:{...peer,id:"owner"}};
 assert.equal(chatObservedActivity("peer",null,[incoming,automatic,mine],[]),incoming.createdAt);
 assert.equal(chatObservedActivity("peer",null,[],[{userId:"peer",readAt:"2026-12-21T04:58:00Z"}]),"2026-12-21T04:58:00Z");
 assert.equal(chatObservedActivity("peer",null,[automatic,mine],[{userId:"owner",readAt:"2026-12-21T05:00:00Z"}]),null);
 assert.equal(chatObservedActivity("peer","2026-12-21T04:59:00Z",[incoming],[]),"2026-12-21T04:59:00Z");
 assert.equal(chatObservedActivity("peer",null,[{...incoming,pending:true}],[]),null);
 assert.equal(chatObservedActivity("peer","bad",[],[]),null);
});
test("presence command is owner-bound and accepts no spoofed identity or client clock",()=>{
 assert(chatCommand.safeParse({action:"presence"}).success);
 assert(!chatCommand.safeParse({action:"presence",userId:"peer"}).success);
 assert(!chatCommand.safeParse({action:"presence",now:"2026-12-21"}).success);
});


test("recent activity dot follows the existing label cutoff",()=>{
 const now=Date.parse("2026-12-24T06:00:00Z");
 assert.equal(chatIsRecentlyActive(null,now),false);
 assert.equal(chatIsRecentlyActive("bad",now),false);
 assert.equal(chatIsRecentlyActive(new Date(now-89_999).toISOString(),now),true);
 assert.equal(chatIsRecentlyActive(new Date(now-90_000).toISOString(),now),false);
 assert.equal(chatIsRecentlyActive(new Date(now-300_000).toISOString(),now),false);
});
