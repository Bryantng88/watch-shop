const DAY = 86400000;
function dateValue(value: string) {
  const at = Date.parse(value + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== value) throw Error("Ngày không hợp lệ");
  return at;
}
export function workRangeEnd(date: string, days: number) {
  return date ? new Date(dateValue(date) + (Math.max(1, days) - 1) * DAY).toISOString().slice(0, 10) : "";
}
export function workRangeDays(start: string, end: string) {
  const days = (dateValue(end) - dateValue(start)) / DAY + 1;
  if (days < 1) throw Error("Ngày kết thúc không được trước ngày bắt đầu");
  if (days > 365) throw Error("Thời gian công việc không được vượt quá 365 ngày");
  return days;
}
function minutes(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw Error("Giờ bắt đầu không hợp lệ");
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
export function workDuration(start: string, end: string) {
  return start && end ? String((minutes(end) - minutes(start)) / 60) : start ? "" : "1";
}
export function workDurationEnd(start: string, hours: string) {
  if (!start || !hours) return "";
  const duration = Number(hours) * 60, end = minutes(start) + Math.round(duration);
  if (!Number.isFinite(duration) || duration < 1 || duration > 1440) throw Error("Thời lượng từ 1 phút đến 24 giờ");
  if (end >= 1440) throw Error("Giờ kết thúc vượt ngày đã chọn. Hãy đổi giờ bắt đầu hoặc số giờ làm.");
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
}
