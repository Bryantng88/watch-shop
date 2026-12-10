"use client";
import {TechnicalDetailOptions} from "./TechnicalDetailOptions";
import {useEffect,useRef,useState} from "react";
import {Loader2} from "lucide-react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {ADMIN_UI} from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import type {TechnicianData} from "../../shared/technician-workspace";
import {createTechnicalCaseItem} from "../../server/technician/technician-workspace.actions";

export function TechnicalCaseAddItem({serviceRequestId,details,onCreated,onCancel,onBusyChange,onDirtyChange}:{serviceRequestId:string;details:TechnicianData["details"];onCreated:(id:string)=>void;onCancel:()=>void;onBusyChange:(value:boolean)=>void;onDirtyChange:(value:boolean)=>void}){
 const [catalog,setCatalog]=useState(""),[request,setRequest]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");const inFlight=useRef(false);
 useEffect(()=>{onDirtyChange(!!catalog||!!request);},[catalog,request,onDirtyChange]);
 useEffect(()=>{onBusyChange(busy);},[busy,onBusyChange]);
 useEffect(()=>()=>{onBusyChange(false);onDirtyChange(false);},[onBusyChange,onDirtyChange]);
 async function save(){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");try{const result=await createTechnicalCaseItem({serviceRequestId,technicalDetailCatalogId:catalog,request});if(!result.ok||!result.id){setError(result.error||"Chưa thêm được hạng mục.");return;}onCreated(result.id);}catch{setError("Chưa xác nhận được hạng mục mới. Tải lại phiếu để kiểm tra trước khi thử lại.");}finally{inFlight.current=false;setBusy(false);}}
 return <form aria-label="Thêm hạng mục kỹ thuật" onSubmit={e=>{e.preventDefault();void save();}} className="mb-4 space-y-3 rounded-lg bg-slate-50 p-3">
  <label className="block text-xs text-slate-600">Hạng mục kỹ thuật<select autoFocus required disabled={busy} aria-label="Hạng mục kỹ thuật mới" value={catalog} onChange={e=>setCatalog(e.target.value)} className={ADMIN_UI.input+" mt-1 min-h-11 w-full px-3 text-sm"}><option value="">Chọn hạng mục</option><TechnicalDetailOptions details={details}/></select></label>
  <label className="block text-xs text-slate-600">Yêu cầu cụ thể (nếu có)<textarea aria-label="Yêu cầu hạng mục mới" disabled={busy} rows={2} maxLength={4000} value={request} onChange={e=>setRequest(e.target.value)} className={ADMIN_UI.input+" mt-1 w-full px-3 py-2 text-sm"}/></label>
  {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
  <div className="flex justify-end gap-2"><AdminButton variant="quiet" disabled={busy} onClick={onCancel}>Bỏ qua</AdminButton><AdminButton variant="secondary" type="submit" disabled={busy||!catalog}>{busy&&<Loader2 className="h-4 w-4 animate-spin"/>}Thêm hạng mục</AdminButton></div>
 </form>;
}
