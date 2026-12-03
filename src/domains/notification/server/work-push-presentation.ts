export function notificationText(value: unknown, limit: number) {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim() : "";
  return Array.from(text).length > limit ? Array.from(text).slice(0, limit - 1).join("") + "…" : text;
}

export function workUpdatePresentation(input: {title:string;number:number|null;entryTitle?:string;actor:string;body:string|null;activityTitle:string;metadata:unknown;fullRead:boolean}) {
  const actor = notificationText(input.actor, 40) || "Người phụ trách";
  const entry = notificationText(input.entryTitle, 70);
  const metadata = input.metadata && typeof input.metadata === "object" ? input.metadata as Record<string, unknown> : {};
  const target = entry ? ` “${entry}”` : "";
  let description = `${actor} cập nhật${target}`;
  if (input.activityTitle === "Hoàn thành đầu việc" || metadata.status === "DONE") description = `${actor} đã hoàn thành${target || " công việc"}`;
  else if (input.activityTitle === "Mở lại đầu việc") description = `${actor} đã mở lại${target}`;
  else if (typeof metadata.deadlineAt === "string" && metadata.deadlineAt !== metadata.previousDeadlineAt) {
    const date = new Date(metadata.deadlineAt);
    if (Number.isFinite(date.getTime())) {
      const parts=new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Asia/Ho_Chi_Minh"}).formatToParts(date);
      const value=(type:string)=>parts.find(part=>part.type===type)?.value;
      description = `${actor} đổi hạn${target} sang ${value("day")}/${value("month")} · ${value("hour")}:${value("minute")}`;
    }
  } else if (input.activityTitle.startsWith("Cập nhật") && input.body) description += `: ${notificationText(input.body, 140)}`;
  else if (input.activityTitle.startsWith("Sửa")) description = `${actor} chỉnh sửa${target || " công việc"}`;
  return {
    title: notificationText(input.fullRead ? `${input.number ? `CV-${input.number} · ` : ""}${input.title}` : entry || "Đầu việc được chia sẻ", 110),
    body: notificationText(description, 220), actor,
  };
}
