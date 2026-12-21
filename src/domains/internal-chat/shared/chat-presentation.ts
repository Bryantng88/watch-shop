import type { ChatMessage, ChatPerson } from "./chat.types";
const zone = "Asia/Ho_Chi_Minh";
const clock = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: zone,
});
const day = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: zone,
});
export function chatDay(value: string | Date) {
  const parts = Object.fromEntries(
    day.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function chatClock(value: string) {
  return clock.format(new Date(value));
}
const full = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: zone,
});
const weekday = new Intl.DateTimeFormat("vi-VN", {
  weekday: "short",
  timeZone: zone,
});
export function chatFullTime(value: string) {
  return full.format(new Date(value));
}
export function chatDate(value: string, now = new Date()) {
  const stamp = chatDay(value),
    today = chatDay(now);
  if (stamp === today) return "Hôm nay";
  if (stamp === chatDay(new Date(now.getTime() - 86400000))) return "Hôm qua";
  const [year, month, date] = stamp.split("-");
  return `${date}/${month}${year !== today.slice(0, 4) ? "/" + year : ""}`;
}
export function chatPreviewTime(value: string, now = new Date()) {
  if (chatDay(value) === chatDay(now)) return chatClock(value);
  const label = chatDate(value, now);
  if (label === "Hôm qua") return label;
  const days =
    (Date.parse(chatDay(now)) - Date.parse(chatDay(value))) / 86400000;
  if (days > 0 && days < 7) return weekday.format(new Date(value));
  return label;
}
export function sameChatBurst(
  previous: ChatMessage | undefined,
  message: ChatMessage,
  boundary?: string,
) {
  if (
    !previous ||
    message.id === boundary ||
    previous.sender?.id !== message.sender?.id ||
    Boolean(previous.ben) !== Boolean(message.ben)
  )
    return false;
  const gap = Date.parse(message.createdAt) - Date.parse(previous.createdAt);
  return (
    gap >= 0 &&
    gap < 5 * 60000 &&
    chatDay(previous.createdAt) === chatDay(message.createdAt)
  );
}
export function chatPersonLabel(person: Pick<ChatPerson, "name" | "position">) {
  return person.position ? `${person.name} (${person.position})` : person.name;
}
export function chatPosition(roles: readonly { name: string }[]) {
  const labels: Record<string, string> = {
    ADMIN: "Quản trị",
    MANAGER: "Quản lý",
    STAFF: "Nhân viên",
    SALES: "Bán hàng",
    SALE: "Bán hàng",
    SALE_ADMIN: "Quản lý bán hàng",
    ACCESSORY_MANAGER: "Phụ kiện",
    MEDIA: "Media",
    TECHNICAL: "Kỹ thuật",
    TECHNICIAN: "Kỹ thuật",
    ACCOUNTANT: "Kế toán",
    CONTENT: "Nội dung",
  };
  return [
    ...new Set(
      roles
        .map((role) => {
          const name = role.name.trim();
          return labels[name.toUpperCase()] || (/^[A-Z][A-Z0-9_]*$/.test(name) ? "" : name);
        })
        .filter(Boolean),
    ),
  ]
    .sort((a, b) => a.localeCompare(b, "vi"))
    .join(" · ");
}

/** Last observed foreground interaction, not an online or read-receipt claim. */
export function chatLastAccess(value?: string | null, now = Date.now()) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Chưa ghi nhận hoạt động";
  const seconds = Math.floor(Math.max(0, now - Date.parse(value)) / 1000);
  if (seconds < 90) return "Đang hoạt động";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Hoạt động ${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hoạt động ${hours} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ""} trước`;
  const days = Math.floor(hours / 24);
  return `Hoạt động ${days} ngày${hours % 24 ? ` ${hours % 24} giờ` : ""} trước`;
}

export function chatPreviewText(message:{senderId?:string|null;isBen?:boolean;senderName:string;body:string},viewerId:string) {
  const sender=message.isBen?"Ben":message.senderId===viewerId?"Bạn":message.senderName||"Thành viên";
  return `${sender}: ${message.body||"Đã gửi nội dung đính kèm"}`;
}

/** A time block is independent of who speaks; a long pause starts a new block. */
export function startsChatTimeBlock(previous: ChatMessage | undefined, message: ChatMessage) {
  return !previous || chatDay(previous.createdAt)!==chatDay(message.createdAt) || Date.parse(message.createdAt)-Date.parse(previous.createdAt)>=15*60000;
}
export function chatTimeBlockLabel(value:string, now=new Date()) {
  return `${chatClock(value)} · ${chatDate(value,now)}`;
}
export function chatDeliveryLabel(message:Pick<ChatMessage,"pending"|"error"|"sequence">, summary?:{seen:number;total:number}, {vault=false,group=false}:{vault?:boolean;group?:boolean}={}) {
  if(message.error)return "Gửi thất bại";
  if(message.pending||message.sequence==="0")return "Đang gửi…";
  if(vault)return "Đã lưu";
  if(summary&&summary.total>0&&summary.seen>0&&summary.seen<=summary.total)return group?`Đã xem ${summary.seen}/${summary.total}`:"Đã xem";
  return "Đã gửi";
}

/** Confirmed observations of this person only; never another sender or an automated Ben reply. */
export function chatObservedActivity(personId: string, profile: string | null | undefined, messages: readonly ChatMessage[], reads: readonly {userId:string;readAt?:string|null}[]) {
  const candidates=[profile,...messages.filter(message=>!message.ben&&!message.pending&&!message.error&&message.sender?.id===personId).map(message=>message.createdAt),...reads.filter(row=>row.userId===personId).map(row=>row.readAt)];
  return candidates.filter((value):value is string=>Boolean(value&&Number.isFinite(Date.parse(value)))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||null;
}
