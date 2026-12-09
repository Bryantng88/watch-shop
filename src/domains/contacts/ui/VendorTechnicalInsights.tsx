"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminTextAction} from "@/domains/shared/ui/admin-design-contract/AdminTextAction";
import {AdminContentDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {AdminDetailSection,ADMIN_DETAIL} from "@/domains/shared/ui/admin-design-contract/AdminDetail";
import {AdminListFooter} from "@/domains/shared/ui/admin-design-contract/AdminListFooter";
import {ADMIN_OPERATION_LIST as table,ADMIN_OPERATION_LIST_STYLE} from "@/domains/shared/ui/admin-design-contract/AdminOperationList";
import {ADMIN_UI} from "@/domains/shared/ui/admin-design-contract/admin-ui.tokens";
import {readUiResponse,uiFeedbackMessage} from "@/domains/shared/feedback/read-ui-response";
import type {TechnicalInsights,TechnicalPriceGroup} from "../shared/vendor-technical-insights";

const money=(n:number,currency:string)=>`${n.toLocaleString("vi-VN",{maximumFractionDigits:2})} ${currency}`;
const date=(value:string)=>new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(value));
function useInsights(id:string,period:string,page:number,group?:TechnicalPriceGroup){
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<{key:string;data?:TechnicalInsights;error?:string}>({key:""});
 const key=`${id}:${period}:${page}:${group?.key??""}:${group?.currency??""}:${attempt}`;
 useEffect(()=>{
  const controller=new AbortController();
  const query=new URLSearchParams({period,page:String(page),...(group?{group:group.key,currency:group.currency}:{})});
  void fetch(`/api/admin/vendors/${encodeURIComponent(id)}/technical-insights?${query}`,{signal:controller.signal,cache:"no-store"})
   .then(response=>readUiResponse(response,"Không tải được thống kê chi phí."))
   .then(data=>{if(!controller.signal.aborted)setState({key,data:data as unknown as TechnicalInsights});})
   .catch(error=>{if(!controller.signal.aborted)setState({key,error:uiFeedbackMessage(error,"Không tải được thống kê chi phí.")});});
  return()=>controller.abort();
 },[id,period,page,group,key]);
 return {data:state.key===key?state.data:undefined,error:state.key===key?state.error:undefined,retry:()=>setAttempt(value=>value+1)};
}
function Feedback({error,retry}:{error?:string;retry:()=>void}){
 return error?<p role="alert">{error} <AdminButton variant="quiet" density="compact" onClick={retry}>Thử lại</AdminButton></p>:<p role="status" className={ADMIN_DETAIL.metadata}>Đang tải thống kê chi phí…</p>;
}
function Samples({id,period,group,onClose}:{id:string;period:string;group:TechnicalPriceGroup;onClose:()=>void}){
 const [page,setPage]=useState(1);const {data,error,retry}=useInsights(id,period,page,group);
 return <AdminContentDialog title={`Hồ sơ tính giá · ${group.name}`} onClose={onClose}>
  <p className={ADMIN_DETAIL.metadata}>Chỉ các hồ sơ hoàn tất, có chi phí thực tế trong khoảng thời gian đã chọn.</p>
  {!data?<Feedback error={error} retry={retry}/>:<>
   <div className={table.mediaScroll} style={ADMIN_OPERATION_LIST_STYLE}><table className={table.mediaTable} aria-label="Hồ sơ tính giá kỹ thuật"><thead><tr><th scope="col">Hồ sơ</th><th scope="col">Ngày ghi nhận</th><th scope="col">Chi phí thực tế</th></tr></thead><tbody>
    {data.samples.map(row=><tr key={`${row.source}:${row.id}`}><td><Link className="underline" href={`/admin/services/${encodeURIComponent(row.serviceRequestId)}/technical`}>{row.reference}{row.source==="TI"?` · TI ${row.id.slice(0,8)}`:" · Service"}</Link></td><td>{date(row.completedAt)}</td><td>{money(row.amount,row.currency)}</td></tr>)}
   </tbody></table></div>
   {!data.samples.length&&<p>Không còn hồ sơ phù hợp. Dữ liệu nguồn có thể vừa thay đổi.</p>}
   <AdminListFooter total={data.total} unit="lượt" page={page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} onPrevious={()=>setPage(v=>v-1)} onNext={()=>setPage(v=>v+1)}/>
  </>}
 </AdminContentDialog>;
}
export function VendorTechnicalInsights({id}:{id:string}){
 const [period,setPeriod]=useState("12"),[page,setPage]=useState(1),[selected,setSelected]=useState<TechnicalPriceGroup|null>(null);
 const {data,error,retry}=useInsights(id,period,page);
 return <AdminDetailSection title="Chi phí kỹ thuật thực tế" description="Giá trung bình theo nghiệp vụ, lấy từ TI/service đã hoàn tất và chi phí đã ghi nhận. Không dùng giá dự kiến hoặc đề xuất chưa duyệt." actions={<label className="text-xs">Thời gian<select aria-label="Thời gian thống kê chi phí" className={`${ADMIN_UI.input} ml-2`} value={period} onChange={event=>{setPeriod(event.target.value);setPage(1);setSelected(null);}}><option value="3">3 tháng gần nhất</option><option value="6">6 tháng gần nhất</option><option value="12">12 tháng gần nhất</option><option value="all">Tất cả thời gian</option></select></label>}>
  {!data?<Feedback error={error} retry={retry}/>:<>
   {!data.groups.length?<p className={ADMIN_DETAIL.metadata}>Chưa có dữ liệu chi phí thực tế theo nghiệp vụ trong thời gian này.</p>:<div className={table.mediaScroll} style={ADMIN_OPERATION_LIST_STYLE}><table className={table.mediaTable} aria-label="Giá trung bình theo nghiệp vụ kỹ thuật"><thead><tr>{["Nghiệp vụ","Số lượt","Giá trung bình","Thấp nhất – Cao nhất","Gần nhất"].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
    {data.groups.map(row=><tr key={`${row.key}:${row.currency}`}><td>{row.name}</td><td><AdminTextAction aria-haspopup="dialog" aria-label={`Xem ${row.count} lượt ${row.name} (${row.currency})`} onClick={()=>setSelected(row)}>{row.count} lượt</AdminTextAction>{row.count<3&&<p className={ADMIN_DETAIL.metadata}>Ít mẫu</p>}</td><td className="font-semibold tabular-nums">{money(row.average,row.currency)}</td><td>{money(row.minimum,row.currency)} – {money(row.maximum,row.currency)}</td><td>{money(row.latestAmount,row.currency)}<p className={ADMIN_DETAIL.metadata}>{date(row.latestAt)}</p></td></tr>)}
   </tbody></table></div>}
   <AdminListFooter total={data.total} unit="nhóm nghiệp vụ" page={page} totalPages={Math.max(1,Math.ceil(data.total/data.pageSize))} onPrevious={()=>setPage(v=>v-1)} onNext={()=>setPage(v=>v+1)}/>
   {(data.unclassified>0||data.unpriced>0)&&<p className={ADMIN_DETAIL.metadata}>Chưa tính vào giá theo nghiệp vụ: {data.unclassified} lượt chưa phân loại; {data.unpriced} lượt chưa có chi phí thực tế hợp lệ.</p>}
   <p className={ADMIN_DETAIL.metadata}>Mỗi TI tính một lần theo chi phí thực tế. Service chỉ lấy phiếu chưa có TI; không cộng lại log của TI. Các loại tiền được thống kê riêng. Chi phí có thể gồm vật tư, chưa phải đơn giá công riêng.</p>
  </>}
  {selected&&createPortal(<Samples id={id} period={period} group={selected} onClose={()=>setSelected(null)}/>,document.body)}
 </AdminDetailSection>;
}
