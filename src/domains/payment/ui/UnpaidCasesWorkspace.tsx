"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {ArrowUpRight,ChevronLeft,ChevronRight,Loader2,RefreshCw} from "lucide-react";
import {AdminRouteWorkspace} from "@/domains/shared/ui/admin-design-contract/AdminRouteWorkspace";
import {AdminWorkspaceNavigation} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation";
import {AdminWorkspaceHeading} from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading";
import {AdminDataTable} from "@/domains/shared/ui/admin-design-contract/AdminDataTable";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {AdminLinkAction} from "@/domains/shared/ui/admin-design-contract/AdminLinkAction";
import {AdminContentDialog} from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import {AdminListThumbnail} from "@/domains/shared/ui/admin-design-contract/AdminListThumbnail";
import {AdminListDateTime} from "@/domains/shared/ui/admin-design-contract/AdminListDateTime";
import {AdminSearchField} from "@/domains/shared/ui/admin-design-contract/AdminSearchField";
import {AdminMoney} from "@/domains/shared/ui/admin-design-contract/AdminMoney";
import {useOperationsNavigation} from "@/domains/shared/ui/navigation/OperationsNavigationProvider";
import {operationsStageLinks,UNPAID_AREAS,unpaidAreaHref,type UnpaidArea} from "@/domains/shared/ui/navigation/operations-navigation";
import {unpaidPaymentHref,type UnpaidCase,type UnpaidCasePage,type UnpaidCasePaymentsPage} from "../shared/unpaid-cases";
import {PAYMENT_PURPOSE_LABEL} from "../shared/payment.constants";
import styles from "./UnpaidCasesWorkspace.module.css";

async function read<T>(params:URLSearchParams,signal:AbortSignal):Promise<T>{
  const response=await fetch(`/api/admin/payments/unpaid-cases?${params}`,{cache:"no-store",signal});
  const data=await response.json().catch(()=>null);
  const valid=response.ok&&data&&Array.isArray(data.items)&&data.area===params.get("area")&&Number.isSafeInteger(data.total)&&data.total>=0&&Number.isSafeInteger(data.totalPages)&&data.totalPages>0
    &&(params.has("caseId")?data.caseId===params.get("caseId"):Number.isSafeInteger(data.allCount)&&data.allCount>=0);
  if(!valid)throw Error(data?.error||"Chưa tải được hồ sơ chưa thanh toán. Vui lòng thử lại.");
  return data as T;
}
const directionLabel=(direction:string)=>direction==="IN"?"Cần thu":direction==="OUT"?"Cần chi":"Còn thiếu";

function PaymentDetails({area,item,canOpenPayment,onClose}:{area:UnpaidArea;item:UnpaidCase;canOpenPayment:boolean;onClose:()=>void}){
  const [page,setPage]=useState(1),[version,setVersion]=useState(0);
  const [data,setData]=useState<UnpaidCasePaymentsPage|null>(null),[error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{const refresh=()=>{if(document.visibilityState!=="hidden")setVersion(value=>value+1);};window.addEventListener("focus",refresh);return()=>window.removeEventListener("focus",refresh);},[]);
  useEffect(()=>{
    const request=new AbortController();setLoading(true);setError("");setData(null);
    void read<UnpaidCasePaymentsPage>(new URLSearchParams({area,caseId:item.id,page:String(page)}),request.signal)
      .then(result=>{if(!request.signal.aborted)setData(result);})
      .catch(e=>{if(!request.signal.aborted)setError(e instanceof Error?e.message:"Chưa tải được các khoản thanh toán.");})
      .finally(()=>{if(!request.signal.aborted)setLoading(false);});
    return()=>request.abort();
  },[area,item.id,page,version]);
  return <AdminContentDialog layout="workspace" title={item.title} description={item.refNo||UNPAID_AREAS[area].label} leading={<AdminListThumbnail src={item.imageUrl} label={item.title}/>} onClose={onClose}
    footer={<div className="flex w-full flex-wrap items-center justify-between gap-3"><span className="text-xs text-slate-500">{data?`${data.total} khoản chưa thanh toán`:"Các khoản chưa thanh toán"}</span><AdminButton variant="quiet" onClick={onClose}>Đóng</AdminButton></div>}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">Các khoản còn thiếu</h3><AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Tải lại các khoản thanh toán" disabled={loading} onClick={()=>setVersion(value=>value+1)}><RefreshCw size={16}/></AdminButton></div>
    {error?<p role="alert" className="text-sm text-rose-700">{error}<AdminButton variant="quiet" onClick={()=>setVersion(value=>value+1)}>Thử lại</AdminButton></p>:loading?<p role="status" className="text-sm text-slate-500">Đang tải các khoản thanh toán…</p>:<>
      <AdminDataTable label="Các khoản chưa thanh toán của hồ sơ" items={data?.items??[]} rowKey={payment=>payment.id} mobile="stack" minWidth={560} empty="Hồ sơ không còn khoản chưa thanh toán."
        columns={[
          {key:"identity",label:"Khoản thanh toán",primary:true,cell:payment=><div><span className="block text-sm font-semibold">{payment.label||(PAYMENT_PURPOSE_LABEL as Record<string,string>)[payment.purpose]||"Khoản chưa thanh toán"}</span><span className="block text-xs text-slate-500">{[payment.refNo,payment.counterparty].filter(Boolean).join(" · ")||"Khoản thanh toán"}</span></div>},
          {key:"amount",label:"Còn thiếu",align:"end",cell:payment=><span className="inline-flex flex-wrap justify-end gap-x-2"><span className="text-xs text-slate-500">{directionLabel(payment.direction)}</span><AdminMoney amount={payment.amount} currency={payment.currency}/></span>},
          {key:"action",label:"",align:"end",cell:payment=>{const target=unpaidPaymentHref(payment);return payment.direction==="UNKNOWN"?<span className="text-xs text-slate-500">Cần xác định thu/chi.</span>:canOpenPayment&&target?<AdminLinkAction variant="quiet" density="compact" href={target} prefetch={false} aria-label={`Mở thanh toán ${payment.refNo||"khoản chưa thanh toán"}`}>Xử lý thanh toán<ArrowUpRight size={14} aria-hidden="true"/></AdminLinkAction>:null;}},
        ]}/>
      {data&&data.totalPages>1&&<div className="mt-3 flex items-center justify-end gap-3"><AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Trang khoản thanh toán trước" disabled={page<=1} onClick={()=>setPage(value=>value-1)}><ChevronLeft size={16}/></AdminButton><span className="text-xs text-slate-500">{page}/{data.totalPages}</span><AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Trang khoản thanh toán sau" disabled={page>=data.totalPages} onClick={()=>setPage(value=>value+1)}><ChevronRight size={16}/></AdminButton></div>}
    </>}
  </AdminContentDialog>;
}

export default function UnpaidCasesWorkspace({area}:{area:UnpaidArea}){
  const router=useRouter(),params=useSearchParams(),navigation=useOperationsNavigation();
  const q=(params.get("q")??"").slice(0,120),rawPage=Number(params.get("page")??1);
  const page=Number.isSafeInteger(rawPage)&&rawPage>0?Math.min(rawPage,100000):1;
  const key=`${area}:${q}:${page}`;
  const [version,setVersion]=useState(0),[loading,setLoading]=useState(true);
  const [loaded,setLoaded]=useState<{key:string;data:UnpaidCasePage}|null>(null);
  const [failure,setFailure]=useState<{key:string;message:string}|null>(null);
  const [selected,setSelected]=useState<{area:UnpaidArea;item:UnpaidCase}|null>(null);
  const refresh=useCallback(()=>setVersion(value=>value+1),[]);
  const data=loaded?.key===key?loaded.data:null,error=failure?.key===key?failure.message:null;
  const hasDetails=selected?.area===area;
  useEffect(()=>{
    const request=new AbortController();setLoading(true);setFailure(null);
    void read<UnpaidCasePage>(new URLSearchParams({area,q,page:String(page)}),request.signal)
      .then(result=>{if(!request.signal.aborted)setLoaded({key,data:result});})
      .catch(e=>{if(!request.signal.aborted)setFailure({key,message:e instanceof Error?e.message:"Chưa tải được hồ sơ."});})
      .finally(()=>{if(!request.signal.aborted)setLoading(false);});
    return()=>request.abort();
  },[area,q,page,key,version]);
  useEffect(()=>{const onFocus=()=>{if(!hasDetails&&document.visibilityState!=="hidden")refresh();};window.addEventListener("focus",onFocus);return()=>window.removeEventListener("focus",onFocus);},[refresh,hasDetails]);
  const href=unpaidAreaHref(area);
  const allowedEntries=navigation?.entries??[];
  const current=allowedEntries.find(entry=>entry.key===area);
  const entry=current??{key:area,label:UNPAID_AREAS[area].label,href};
  const entries=current?allowedEntries:[...allowedEntries,entry];
  const stages=[...(current?operationsStageLinks(area):[]),{href,label:UNPAID_AREAS[area].unpaidLabel,count:error?undefined:data?.allCount}];
  const canOpenPayment=!!navigation&&(!!navigation.actor.roles?.includes("ADMIN")||navigation.actor.permissions.includes("TASK_VIEW"));
  function navigate(nextPage:number,query=q){const next=new URLSearchParams({area});if(query)next.set("q",query);if(nextPage>1)next.set("page",String(nextPage));router.replace(`/admin/coordination/unpaid?${next}`);}
  function search(event:FormEvent<HTMLFormElement>){event.preventDefault();navigate(1,String(new FormData(event.currentTarget).get("q")??"").trim());}
  return <AdminRouteWorkspace title="Vận hành" navigationLabel="Vận hành" storageKey="admin:operations:menu-width:v1" entries={entries} selected={entry.href}
    selectedNavigation={<AdminWorkspaceNavigation compact label={`Theo dõi ${UNPAID_AREAS[area].label}`} entries={stages} selected={href}/> }>
    <section className="min-w-0" aria-label={`${UNPAID_AREAS[area].label} chưa thanh toán`}>
      <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3"><AdminWorkspaceHeading iconId={area==="technical"?"technical":area==="shipment"?"shipment":area==="order"?"order":"acquisition"}>{`${UNPAID_AREAS[area].label} · ${UNPAID_AREAS[area].unpaidLabel}`}</AdminWorkspaceHeading><AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Tải lại hồ sơ chưa thanh toán" disabled={loading} onClick={refresh}>{loading?<Loader2 size={16} className="animate-spin"/>:<RefreshCw size={16}/>}</AdminButton></div>
      <form role="search" aria-label="Tìm hồ sơ chưa thanh toán" className="mb-4 flex min-w-0 items-center gap-2" onSubmit={search}><AdminSearchField key={`${area}:${q}`} name="q" defaultValue={q} placeholder="Tìm theo tên hoặc mã hồ sơ…" aria-label="Tên hoặc mã hồ sơ" maxLength={120} className="min-w-0 flex-1"/><AdminButton variant="quiet" type="submit">Tìm</AdminButton></form>
      {error?<p role="alert" className="py-4 text-sm text-rose-700">{error}<AdminButton variant="quiet" onClick={refresh}>Thử lại</AdminButton></p>:loading&&!data?<p role="status" className="py-6 text-sm text-slate-500">Đang tải hồ sơ chưa thanh toán…</p>:<div className={styles.list}>
        <AdminDataTable label="Hồ sơ chưa thanh toán" items={data?.items??[]} rowKey={item=>item.id} loading={loading} mobile="stack" minWidth={640} empty="Không có hồ sơ chưa thanh toán phù hợp."
          columns={[
            {key:"identity",label:"Hồ sơ / Đồng hồ",primary:true,width:"54%",cell:item=><AdminButton variant="contextual" className="flex w-full min-w-0 items-center gap-3 text-left" aria-label={`Xem khoản còn thiếu của ${item.refNo||item.title}`} onClick={()=>setSelected({area,item})}><AdminListThumbnail src={item.imageUrl} label={item.title}/><span className="min-w-0 flex-1"><span className={styles.title}>{item.title}</span><span className="mt-1 flex min-w-0 gap-1 text-xs font-normal text-slate-500"><span className="min-w-0 truncate" title={item.refNo||undefined}>{item.refNo||"Hồ sơ"}</span><span className="shrink-0">· {item.paymentCount} khoản</span></span></span></AdminButton>},
            {key:"debt",label:"Còn thiếu",width:"29%",align:"end",cell:item=><div className={styles.balances}>{item.balances.map(balance=><span key={`${balance.currency}:${balance.direction}`} className="flex flex-wrap items-baseline justify-end gap-x-2"><span className="text-xs text-slate-500">{directionLabel(balance.direction)}</span><AdminMoney amount={balance.amount} currency={balance.currency} className={styles.amount}/></span>)}</div>},
            {key:"updated",label:"Cập nhật",width:"17%",align:"end",cell:item=><AdminListDateTime value={item.updatedAt}/>},
          ]}/>
        {data&&<div className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs text-slate-500"><span>{data.total.toLocaleString("vi-VN")} hồ sơ · Trang {page}/{data.totalPages}</span><div className="flex items-center gap-2">{!data.items.length&&page>1&&<AdminButton variant="quiet" density="compact" onClick={()=>navigate(1)}>Về trang đầu</AdminButton>}<AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Trang hồ sơ trước" disabled={page<=1||loading} onClick={()=>navigate(page-1)}><ChevronLeft size={16}/></AdminButton><AdminButton variant="quiet" iconOnly iconLevel={2} aria-label="Trang hồ sơ sau" disabled={page>=data.totalPages||loading} onClick={()=>navigate(page+1)}><ChevronRight size={16}/></AdminButton></div></div>}
      </div>}
      {selected?.area===area&&<PaymentDetails key={`${area}:${selected.item.id}`} area={area} item={selected.item} canOpenPayment={canOpenPayment} onClose={()=>{setSelected(null);refresh();}}/>}
    </section>
  </AdminRouteWorkspace>;
}
