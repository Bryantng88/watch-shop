"use client";
import {useEffect,useRef,useState} from "react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminFormDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {prepareBulkTechnicalVendor,assignBulkTechnicalVendor} from "../../server/technician/technical-bulk-vendor.actions";
export function TechnicalBulkVendor({ids,onClose,onSaved}:{ids:string[];onClose:()=>void;onSaved:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<typeof prepareBulkTechnicalVendor>>|null>(null),[vendor,setVendor]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let current=true;void prepareBulkTechnicalVendor(ids).then(value=>{if(current)setData(value);}).catch(()=>{if(current)setError("Chưa tải được hạng mục hoặc bạn không có quyền giao kỹ thuật.");});return()=>{current=false;};},[ids]);
 async function save(){if(lock.current||!data?.items.length||!vendor)return;lock.current=true;setBusy(true);setError("");try{const result=await assignBulkTechnicalVendor({vendorId:vendor,items:data.items.map(({id,version})=>({id,version}))});if(!result.ok){setError(result.error||"Chưa giao được hạng mục.");return;}onSaved();}catch{setError("Chưa giao được hạng mục. Tải lại để kiểm tra trước khi thử lại.");}finally{lock.current=false;setBusy(false);}}
 return <AdminFormDialog title="Giao kỹ thuật cho NCC" busy={busy} onClose={onClose} footer={<div className="flex justify-end gap-2"><AdminButton variant="secondary" disabled={busy} onClick={onClose}>Đóng</AdminButton><AdminButton variant="primary" disabled={busy||!vendor||!data?.items.length} onClick={()=>void save()}>{busy?"Đang giao…":`Giao ${data?.items.length||0} hạng mục`}</AdminButton></div>}>
 {error&&<p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
 {!data?<p role="status">Đang tải…</p>:<><p className="mb-3 text-sm text-slate-600">Chỉ giao các hạng mục chưa bắt đầu trong {ids.length} watch đã chọn. Giữ nguyên phân loại; chưa chuyển sang đang xử lý.</p><label className="block text-sm">Nhà cung cấp kỹ thuật<select value={vendor} disabled={busy} onChange={e=>setVendor(e.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Chọn NCC</option>{data.vendors.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><ul data-admin-rows className="mt-4 divide-y divide-slate-100">{data.items.map(item=><li key={item.id} className="py-2 text-sm">{item.title}{item.vendor&&<span className="block text-xs text-slate-500">Đang giao: {item.vendor}</span>}</li>)}</ul>{!data.items.length&&<p>Không có hạng mục chưa bắt đầu để giao.</p>}</>}
 </AdminFormDialog>;
}
