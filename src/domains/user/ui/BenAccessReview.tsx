"use client";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type {BenAccessDraft,BenAccessJob} from "../shared/ben-access";
export function BenAccessReview({draft,job,busy,onApprove}:{draft?:BenAccessDraft;job?:BenAccessJob;busy:boolean;onApprove:()=>void}){
 const review=draft||job?.draft;if(!review)return null;
 return <section aria-label="Cấp quyền truy cập Ben" className="space-y-2 border-y border-slate-200 py-4 text-sm">
  <h3 className="font-semibold">Cấp quyền truy cập Ben</h3>
  <p>{review.name} · <strong className="break-all">{review.email}</strong></p>
  <p className="text-xs text-slate-500">Chỉ {review.hostname}. Giữ điều kiện bảo vệ của chính sách mẫu; không thay đổi vai trò, quyền nghiệp vụ hay liên kết Google.</p>
  {draft?<AdminButton variant="primary" type="button" disabled={busy} onClick={onApprove}>Xác nhận cấp quyền Ben</AdminButton>:<p role="status">{job?.status==="SUCCEEDED"?"Đã xác nhận quyền truy cập Ben.":job?.status==="QUEUED"||job?.status==="PROCESSING"?"Đang kiểm tra và cấp quyền…":`Chưa hoàn tất. ${job?.error||"Hãy kiểm tra lại trước khi chuẩn bị yêu cầu mới."}`}</p>}
 </section>;
}
