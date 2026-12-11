"use client";
import {AdminGroupedPanel} from "@/domains/shared/ui/admin-design-contract/AdminGroupedPanel";
import {useEffect,useState} from "react";
import VendorReportReview from "../vendor-portal/VendorReportReview";
import type {TechnicianData} from "../../shared/technician-workspace";

/** Review reports at case scope; each report still uses its canonical root TI command. */
export function TechnicalCaseVendorReports({reports,onSaved,onBusyChange,onDirtyChange,onPendingReviewChange,focusRequest=0}:{reports:NonNullable<TechnicianData["caseVendorReports"]>;onSaved:()=>void;onBusyChange:(busy:boolean)=>void;onDirtyChange:(dirty:boolean)=>void;onPendingReviewChange?:(count:number|null)=>void;focusRequest?:number}){
 const [busy,setBusy]=useState<Record<string,boolean>>({}),[dirty,setDirty]=useState<Record<string,boolean>>({});
 const [pending,setPending]=useState<Record<string,boolean>>({});
 useEffect(()=>{onPendingReviewChange?.(reports.every(report=>report.issueId in pending)?reports.filter(report=>pending[report.issueId]).length:null);},[pending,reports,onPendingReviewChange]);
 useEffect(()=>{onBusyChange(reports.some(report=>busy[report.issueId]));},[busy,reports,onBusyChange]);
 useEffect(()=>{onDirtyChange(reports.some(report=>dirty[report.issueId]));},[dirty,reports,onDirtyChange]);
 useEffect(()=>()=>{onBusyChange(false);onDirtyChange(false);},[onBusyChange,onDirtyChange]);
 const update=(setter:typeof setBusy,id:string,value:boolean)=>setter(current=>current[id]===value?current:{...current,[id]:value});
 return <div className="mt-5"><AdminGroupedPanel title="Báo cáo NCC & nghiệm thu" label="Báo cáo NCC và nghiệm thu">{reports.map(report=><VendorReportReview key={report.issueId} issueId={report.issueId} embedded scope="case" focusRequest={focusRequest} onSaved={onSaved} onReviewStatusChange={value=>update(setPending,report.issueId,value)} onBusyChange={value=>update(setBusy,report.issueId,value)} onDirtyChange={value=>update(setDirty,report.issueId,value)}/>)}</AdminGroupedPanel></div>;
}
