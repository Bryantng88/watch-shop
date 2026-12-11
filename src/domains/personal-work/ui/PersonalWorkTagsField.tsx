"use client";


export function parsePersonalWorkTags(value: string) {
  return [...new Set(value.split(",").map(tag => tag.trim()).filter(Boolean))];
}

/** Supplementary labels are independent of the structured group and work type. */
export default function PersonalWorkTagsField({ value, onChange, disabled = false }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return <label className="block space-y-1.5">
    <span className="text-xs font-semibold text-slate-600">Nhãn bổ sung</span>
    <input value={value} onChange={event => onChange(event.target.value)} disabled={disabled}
      placeholder="Ví dụ: gấp, chờ phản hồi (ngăn cách bằng dấu phẩy)"
      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
  </label>;
}
