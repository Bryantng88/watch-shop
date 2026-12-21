import type {BenAccessDraft,BenAccessJob} from "@/domains/user/shared/ben-access";
import type {PendingReview} from "./review-approval";
import type {OrderServicesDraft,UpdatedServiceOrder} from "./service-order-contract";
import type {MediaPostDraft,CreatedMediaPost} from "./media-post-contract";
import type {PersonalWorkUpdateDraft,UpdatedPersonalWork} from "./personal-work-update";
import type {PersonalWorkDraft,CreatedPersonalWork} from "./personal-work-contract";
import type {CodeDraft,CodeJob} from "./code-contract";
import type {AssistantOrderDraft,CreatedAssistantOrder} from "./order-contract";
import { isCustomerRequest, type CustomerRequest } from "./customer-request";
export type Context = { kind: string; label: string; href: string; id?: string };
export type Step = { id: string; title: string; department: string; assignee: string; description: string; dependsOn: string[] };
export type ProductCard = { id:string; title:string; sku:string|null; salePrice?:string|null; images:{src:string;alt:string}[] };
export type Message = { adminOnly?:boolean; id: string; role: "user" | "assistant"; text: string; imageProductIds?:string[]; compactProductCards?:boolean; mediaDraftRequest?:{productId:string;sourceMessageId:string;mode?:"draft"|"inspect"}; products?:ProductCard[]; navigationResult?:{code:string}; navigationKey?:string; navigationRequestKey?:string; navigation?:{key:string;label:string;href:string}; repositoryAccess?:boolean; repositorySources?:{commitSha:string;path?:string;startLine?:number;endLine?:number;url?:string}[]; requiredPermissions?:string[]; requiredTaskIds?:string[] };
export type Conversation = {benAccessDraft?:BenAccessDraft;benAccessJob?:BenAccessJob;benAccessAudit?:BenAccessJob[];pendingReview?:PendingReview;orderServicesDraft?:OrderServicesDraft;updatedServiceOrders?:UpdatedServiceOrder[];mediaPostDraft?:MediaPostDraft;createdMediaPosts?:CreatedMediaPost[];personalWorkUpdateDraft?:PersonalWorkUpdateDraft;updatedPersonalWork?:UpdatedPersonalWork[];personalWorkDraft?:PersonalWorkDraft;createdPersonalWork?:CreatedPersonalWork[]; codeDraft?:CodeDraft;codeJob?:CodeJob;codeJobHistory?:CodeJob[]; id: string; title: string; context: Context | null; messages: Message[]; steps: Step[]; approved: boolean; tasks: (Step & { status: string })[]; customerRequest?: CustomerRequest; approvedRequests?:{revision:number;request:CustomerRequest}[]; orderDraft?:AssistantOrderDraft;createdOrders?:CreatedAssistantOrder[];permissionRequest?:{summary:string;revision:number}; permissionRequests?:{revision:number;reference:string}[]; capabilities?:{canAppendOrderServices?:boolean;canSchedulePersonalCodex?:boolean;canCreateMediaPosts?:boolean;canUpdatePersonalWork?:boolean;canAssignPersonalWork?:boolean;canCreatePersonalWork?:boolean;canRunCode?:boolean;canMergeCode?:boolean;canDeployCode?:boolean;canDeployProduction?:boolean;canReviewProductionMain?:boolean;canCreateTasks:boolean;canCreateTechnical:boolean;canCreateOrders?:boolean}; updatedAt: string; revision?:number; runStatus?:string; errorCode?:string|null };
export type Scenario = "normal" | "clarify" | "error" | "denied";
export function isProductContext(context: Context | null | undefined) {
  return !!context && /^\/admin\/(watches|products)(\/|$)/.test(context.href);
}
export function pageContext(pathname: string): Context {
  const parts = pathname.split("/").filter(Boolean), section = parts[1];
  if (!isProductContext({kind:"",label:"",href:pathname})) return { kind: "unsupported", label: "Chưa bật ngữ cảnh ở màn hình này", href: pathname };
  const label = "Sản phẩm";
  const id = parts[2];
  if (id && !["new", "create", "edit"].includes(id)) return { kind: section, label: `${label} · ${decodeURIComponent(id).slice(0, 48)}`, id, href: pathname };
  return { kind: "list", label, href: pathname };
}
export function newConversation(context: Context | null): Conversation {
  return { id: crypto.randomUUID(), title: "Trao đổi mới", context, messages: [], steps: [], approved: false, tasks: [], updatedAt: new Date().toISOString() };
}
export function followScreenWhileEmpty(conversation: Conversation, current: Context): Conversation {
  if (!conversation.context || conversation.messages.length || conversation.steps.length || conversation.approved) return conversation;
  return { ...conversation, context: current };
}
export function sampleSteps(): Step[] {
  return [
    { id: "s1", title: "Xác minh yêu cầu và tình trạng", department: "TECHNICAL", assignee: "technical", description: "Kiểm tra tình trạng và điều kiện cần đáp ứng; ghi nhận kết quả để các bộ phận phối hợp.", dependsOn: [] },
    { id: "s2", title: "Chuẩn bị phương án phối hợp", department: "OPERATION", assignee: "operation", description: "Đối chiếu kết quả kiểm tra, xác minh nguồn lực và phương án thực hiện; chưa cam kết giá hoặc thời hạn.", dependsOn: ["s1"] },
    { id: "s3", title: "Tổng hợp và phản hồi", department: "SALES", assignee: "sales", description: "Tổng hợp kết quả để người phụ trách kiểm tra trước khi phản hồi khách.", dependsOn: ["s2"] },
  ];
}
export function removeStep(steps: Step[], id: string) {
  return steps.filter(step => step.id !== id).map(step => ({ ...step, dependsOn: step.dependsOn.filter(key => key !== id) }));
}
export function simulateReply(text: string, scenario: Scenario, context: Context | null, clarifying: boolean) {
  if (scenario === "error") return { text: "Giả lập lỗi xử lý. Yêu cầu chưa tạo công việc. Bạn có thể đổi kịch bản rồi thử lại.", steps: [] };
  if (scenario === "denied") return { text: "Giả lập không đủ quyền với đối tượng này. Không tra cứu hoặc tạo việc. Bạn cần người có thẩm quyền xử lý; AI không cấp thêm quyền.", steps: [] };
  if (scenario === "clarify" && !clarifying) return { text: "Bạn muốn đạt kết quả gì, và cần bộ phận nào hỗ trợ? Hãy bổ sung điều kiện cần xác minh. Đây là câu hỏi mẫu, chưa đọc dữ liệu nghiệp vụ.", steps: [] };
  if (!context && !clarifying) return { text: "Yêu cầu này liên quan tới đối tượng hoặc công việc nào? Bạn có thể chọn màn hình hiện tại làm ngữ cảnh, hoặc mô tả đối tượng trong tin tiếp theo.", steps: [] };
  if (/tóm tắt|kiểm tra|tình hình/i.test(text) && !/đề xuất|tạo việc/i.test(text)) return { text: `Bản tóm tắt mẫu cho ${context?.label || "yêu cầu của bạn"}: cần làm rõ nhu cầu, kiểm tra điều kiện thực hiện và thống nhất người phụ trách. Chưa có dữ liệu thật về tiến độ, thanh toán hoặc tồn kho. Nếu cần, hãy yêu cầu tôi đề xuất các công việc phối hợp.`, steps: [] };
  return { text: `Tôi đề xuất 3 bước phối hợp cho ${context?.label || "yêu cầu bạn vừa mô tả"}. Đây là phương án mẫu, không suy ra từ dữ liệu thật. Bạn có thể sửa nội dung, bộ phận, người nhận và thứ tự phụ thuộc trước khi xác nhận. Quan hệ trước/sau chỉ để tham khảo, chưa tự chuyển trạng thái.`, steps: sampleSteps() };
}
export function readConversations(raw: string | null): Conversation[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is Conversation => Boolean(c && typeof c === "object" && typeof c.id === "string" && typeof c.title === "string" && typeof c.updatedAt === "string" && Array.isArray(c.messages) && c.messages.length <= 40 && c.messages.every((m: Message) => typeof m.id === "string" && ["user", "assistant"].includes(m.role) && typeof m.text === "string") && Array.isArray(c.steps) && Array.isArray(c.tasks) && [...c.steps, ...c.tasks].every((s: Step) => typeof s.id === "string" && typeof s.title === "string" && typeof s.department === "string" && typeof s.assignee === "string" && typeof s.description === "string" && Array.isArray(s.dependsOn)) && typeof c.approved === "boolean" && (c.customerRequest === undefined || isCustomerRequest(c.customerRequest)) && (c.context === null || (typeof c.context?.label === "string" && typeof c.context?.href === "string" && c.context.href.startsWith("/admin/"))))).slice(0, 20);
  } catch { return []; }
}
