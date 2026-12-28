"use client";
import { useEffect, useState } from "react";
import { workDuration, workDurationEnd, workRangeDays, workRangeEnd } from "../shared/work-date-range";

export function PersonalWorkScheduleFields({ date, days, start, end, disabled = false, onChange, onValidityChange }: {
  date: string; days: number; start: string; end: string; disabled?: boolean;
  onChange: (date: string, days: number, start: string, end: string) => void;
  onValidityChange: (message: string | null) => void;
}) {
  const [hours, setHours] = useState(() => workDuration(start, end));
  useEffect(() => { if (!start || !end || end > start) setHours(workDuration(start, end)); }, [start, end]);
  const report = (message: string | null) => onValidityChange(message);
  const dates = (from: string, to: string) => {
    try {
      const count = from ? workRangeDays(from, to || from) : 1;
      onChange(from, count, from && count === 1 ? start : "", from && count === 1 ? end : "");
      report(null);
    } catch (failure) { report(failure instanceof Error ? failure.message : "Lịch không hợp lệ"); }
  };
  const timing = (nextStart: string, nextHours: string) => {
    try { onChange(date, days, nextStart, workDurationEnd(nextStart, nextHours)); report(null); }
    catch (failure) { onChange(date, days, nextStart, end); report(failure instanceof Error ? failure.message : "Lịch không hợp lệ"); }
  };
  const field = "h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
  return <div className="space-y-3" data-work-date-range>
    <div className="grid grid-cols-2 gap-3">
      <label className="min-w-0 space-y-1.5 text-xs font-semibold text-slate-600">Ngày bắt đầu
        <input type="date" value={date} disabled={disabled} className={field} onChange={event => { const next = event.target.value, previousEnd = workRangeEnd(date, days); dates(next, !next || next > previousEnd ? next : previousEnd); }}/>
      </label>
      <label className="min-w-0 space-y-1.5 text-xs font-semibold text-slate-600">Ngày kết thúc
        <input type="date" value={workRangeEnd(date, days)} min={date || undefined} disabled={disabled || !date} className={field} onChange={event => dates(date, event.target.value)}/>
      </label>
    </div>
    {date && days === 1 && <div className="grid grid-cols-2 gap-3">
      <label className="min-w-0 space-y-1.5 text-xs font-semibold text-slate-600">Giờ bắt đầu
        <input type="time" value={start} disabled={disabled} className={field} onChange={event => timing(event.target.value, hours || "1")}/>
      </label>
      <label className="min-w-0 space-y-1.5 text-xs font-semibold text-slate-600">Làm trong (giờ)
        <input type="number" min={1 / 60} max={24} step="any" value={hours} disabled={disabled || !start} className={field} onChange={event => { setHours(event.target.value); timing(start, event.target.value); }}/>
      </label>
    </div>}
    {date && days === 1 && !start && <p className="text-xs text-slate-500">Bỏ trống giờ bắt đầu để giữ lịch cả ngày.</p>}
  </div>;
}
