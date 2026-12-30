import { WATCH_STYLE_VALUES } from "./watch-style.options";
import { WATCH_CASE_SHAPE_VALUES } from "./watch-case-shape.options";

export const WATCH_MOVEMENT_TYPE_VALUES = ["AUTOMATIC", "HAND_WOUND", "QUARTZ", "SOLAR", "KINETIC", "MECHAQUARTZ", "SPRING_DRIVE", "HYBRID"] as const;
export const WATCH_PROFILE_REQUIRED_LABELS = {
  brandId: "Brand", model: "Model", yearText: "Năm sản xuất", style: "Phong cách",
  movementType: "Loại máy", caseSizeMM: "Đường kính vỏ (mm)", caseShape: "Dáng vỏ", postTargetIds: "Trang đăng / xuất bản",
} as const;
export type WatchProfileField = keyof typeof WATCH_PROFILE_REQUIRED_LABELS;
export type WatchProfileIssues = Partial<Record<WatchProfileField, string>>;
type Profile = {
  basic: { brandId?: unknown; yearText?: unknown; style?: unknown; movementType?: unknown; postTargetIds?: unknown };
  spec: { model?: unknown; caseSizeMM?: unknown; caseShape?: unknown };
};
const text = (value: unknown) => String(value ?? "").trim();

/** Completion only: drafts may contain missing fields. Shared by editor and saved-data guards. */
export function watchProfileIssues({ basic, spec }: Profile): WatchProfileIssues {
  const issues: WatchProfileIssues = {};
  if (!text(basic.brandId)) issues.brandId = "Chọn Brand.";
  if (!text(spec.model)) issues.model = "Nhập Model.";
  if (!text(basic.yearText)) issues.yearText = "Nhập năm sản xuất (ví dụ 1980s).";
  if (!(WATCH_STYLE_VALUES as readonly string[]).includes(text(basic.style))) issues.style = "Chọn phong cách.";
  if (!(WATCH_MOVEMENT_TYPE_VALUES as readonly string[]).includes(text(basic.movementType))) issues.movementType = "Chọn loại máy.";
  const size = text(spec.caseSizeMM);
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(size) || !Number.isFinite(Number(size)) || Number(size) <= 0) issues.caseSizeMM = "Nhập đường kính vỏ lớn hơn 0 mm.";
  if (!(WATCH_CASE_SHAPE_VALUES as readonly string[]).includes(text(spec.caseShape))) issues.caseShape = "Chọn dáng vỏ.";
  if (!Array.isArray(basic.postTargetIds) || !basic.postTargetIds.some(id => text(id))) issues.postTargetIds = "Chọn ít nhất một trang đăng / xuất bản.";
  return issues;
}

export function watchProfileCompletionMessage(issues: WatchProfileIssues) {
  return `Chưa thể hoàn tất mục Thông tin. Cần bổ sung: ${(Object.keys(issues) as WatchProfileField[]).map(key => WATCH_PROFILE_REQUIRED_LABELS[key]).join(", ")}.`;
}
