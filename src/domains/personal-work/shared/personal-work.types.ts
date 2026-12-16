export const PERSONAL_WORK_DOMAINS = [
  { key: "GENERAL", label: "Cá nhân" },
  { key: "WORK", label: "Công việc" },
  { key: "WATCHSHOP", label: "WatchShop" },
  { key: "CODEX_WORK", label: "Codex" },
  { key: "MEDIA", label: "Media" },
  { key: "TECHNICAL", label: "Technical" },
  { key: "SALES", label: "Sales" },
  { key: "ORDER", label: "Đơn hàng" },
  { key: "ACQUISITION", label: "Phiếu nhập" },
] as const;

export type PersonalWorkDomain = (typeof PERSONAL_WORK_DOMAINS)[number]["key"];

export const PERSONAL_WORK_COLORS: Record<PersonalWorkDomain, string> = {
  GENERAL: "#64748b", WATCHSHOP: "#0f766e", CODEX_WORK: "#7c3aed", WORK: "#6366f1", MEDIA: "#8b5cf6", TECHNICAL: "#3b82f6",
  SALES: "#10b981", ORDER: "#f59e0b", ACQUISITION: "#f43f5e",
};

export type PersonalWorkCategory = {
  parentKey?: string | null;
  isBuiltin?: boolean;
  key: string;
  label: string;
  color: string;
  domain: PersonalWorkDomain;
  isDefault: boolean;
};

export function personalCategoryStyle(color: string) {
  return { backgroundColor: `${color}18`, color: "#0f172a" };
}

export const PERSONAL_WORK_TYPES = {
  GENERAL: [
    { key: "REMINDER", label: "Nhắc việc" },
  ],
  WORK: [
    { key: "GENERAL_TASK", label: "Công việc chung" },
    { key: "MEETING", label: "Họp" },
    { key: "PLANNING", label: "Kế hoạch" },
    { key: "ADMIN", label: "Việc hành chính" },
  ],
  WATCHSHOP: [{ key: "GENERAL_TASK", label: "Công việc chung" }],
  CODEX_WORK: [{ key: "GENERAL_TASK", label: "Công việc chung" }],
  MEDIA: [
    { key: "PHOTOGRAPHY", label: "Chụp ảnh" },
    { key: "IMAGE_PROCESSING", label: "Xử lý ảnh" },
    { key: "CONTENT_REVIEW", label: "Kiểm tra nội dung" },
    { key: "MEDIA_POST", label: "Tạo Media Post" },
  ],
  TECHNICAL: [
    { key: "INSPECTION", label: "Kiểm tra kỹ thuật" },
    { key: "REPAIR_FOLLOW_UP", label: "Theo dõi sửa chữa" },
    { key: "PARTS_FOLLOW_UP", label: "Theo dõi linh kiện" },
  ],
  SALES: [
    { key: "CUSTOMER_FOLLOW_UP", label: "Follow-up khách hàng" },
    { key: "QUOTE", label: "Báo giá" },
    { key: "PAYMENT_FOLLOW_UP", label: "Theo dõi thanh toán" },
  ],
  ORDER: [
    { key: "ORDER_PROCESSING", label: "Xử lý đơn hàng" },
    { key: "PAYMENT_COLLECTION", label: "Thu tiền" },
    { key: "SHIPMENT_FOLLOW_UP", label: "Theo dõi giao hàng" },
  ],
  ACQUISITION: [
    { key: "INTAKE_REVIEW", label: "Kiểm tra phiếu nhập" },
    { key: "VENDOR_FOLLOW_UP", label: "Follow-up vendor" },
    { key: "PAYMENT_FOLLOW_UP", label: "Theo dõi thanh toán" },
  ],
} as const satisfies Record<PersonalWorkDomain, readonly { key: string; label: string }[]>;

export type PersonalWorkTargetType = "WATCH" | "ORDER" | "PURCHASE_REQUEST" | "ACQUISITION" | "SERVICE_REQUEST";

export type PersonalWorkTarget = {
  imageUrl?: string | null;
  type: PersonalWorkTargetType;
  id: string;
  label: string;
  secondary: string | null;
  href: string;
};

export type PersonalCodexRun = {
  notBefore?: string | null; id: string; status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED" | "TIMED_OUT"; attempt: number; summary: string | null; errorCode: string | null; resultUrl: string | null; commitSha: string | null; createdAt: string; startedAt: string | null; finishedAt: string | null;
};

export type PersonalWorkItem = {
  canComment?:boolean;
  detachedFrom?:{parentId:string;entryId:string;title:string;number:number|null}|null;
  attachmentCount?: number;
  detailsLoaded?: boolean;
  mergeSources?:{id:string;title:string}[];
  checklistOnly?: boolean;
  createdAt?: string;
  updatedAt?: string;
  reminderMinutes?: number | null;
  personalWorkNumber?: number | null;
  assignedToMe?: boolean;
  assignee?: { id: string; name: string | null } | null;
  codexRun?: PersonalCodexRun | null;
  codexRuns?: PersonalCodexRun[];
  id: string;
  title: string;
  note: string | null;
  status: "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueAt: string | null;
  scheduledEndAt?: string | null;
  estimatedDays: number;
  completedAt: string | null;
  cancelledAt?: string | null;
  cancelledBy?: PersonalWorkUser | null;
  cancellationReason?: string | null;
  domain: PersonalWorkDomain;
  mediaWork?: boolean;
  mediaWatchCount?: number;
  category: PersonalWorkCategory;
  workKind?: PersonalWorkCategory | null;
  workType: string | null;
  targets: PersonalWorkTarget[];
  progressPercent: number;
  progressMode: "MANUAL" | "CHECKLIST";
  checklistLockedAt: string | null;
  activities: PersonalWorkActivity[];
  checklist: PersonalWorkChecklistItem[];
  tags: string[];
  calendar: { synced: boolean; htmlLink: string | null; lastSyncedAt: string | null };
  access: "OWNER" | "EDITOR" | "VIEWER";
  owner: PersonalWorkUser;
  sharedWith: PersonalWorkShare[];
};

export type PersonalWorkActivity = {
  id: string;
  title: string;
  body: string | null;
  occurredAt: string;
  actor: PersonalWorkUser | null;
};

export type PersonalWorkChecklistItem = {
  detachedWork?:{id:string;number:number|null;status:"TODO"|"IN_PROGRESS"|"DONE"|"CANCELLED";canOpen:boolean}|null;
  latestUpdate?: {body:string;occurredAt:string} | null;
  updatedAt?: string;
  startAt?: string | null;
  deadlineAt?: string | null;
  object?: PersonalWorkTarget;
  mediaContext?: {productId?:string;label:string;secondary:string|null;href:string;request:string};
  access?: "OWNER" | "EDITOR" | "VIEWER";
  sharedWith?: PersonalWorkShare[];
  id: string;
  title: string;
  isDone: boolean;
};

export type PersonalWorkUser = {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
};

export type PersonalWorkShare = {
  firstViewedAt?: string | null;
  user: PersonalWorkUser;
  accessLevel: "VIEWER" | "EDITOR";
};

export type PersonalCalendarEvent = {
  pointInTime?:boolean;
  etag?: string;
  canEdit?: boolean;
  recurring?: boolean;
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  htmlLink: string | null;
  location: string | null;
  linkedTaskItemId: string | null;
};

export type PersonalWorkListPage = {items: PersonalWorkItem[]; nextCursor: string | null; total: number; restart?: boolean};

export type PersonalWorkPageData = {
  initialList?: {query: import("./work-list-query").WorkListQuery; page: PersonalWorkListPage};
  pagination?: boolean;
  mergedWorkRedirects?:Record<string,string>;
  codex?: { ready: boolean; reason: string | null; canDispatch: boolean };
  canManageDefaultCategories: boolean;
  categories: PersonalWorkCategory[];
  items: PersonalWorkItem[];
  currentUserId: string;
  availableUsers: PersonalWorkUser[];
  calendar: {
    configured: boolean;
    configurationIssue?: string | null;
    connected: boolean;
    accountEmail: string | null;
    lastSyncedAt: string | null;
    events: PersonalCalendarEvent[];
    loadError: string | null;
  };
};


