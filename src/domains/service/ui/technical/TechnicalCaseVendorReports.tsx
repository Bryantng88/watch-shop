"use client";
import {useEffect,useState} from "react";
import VendorReportReview from "../vendor-portal/VendorReportReview";
import type {TechnicianData} from "../../shared/technician-workspace";

/** Review reports at case scope; each report still uses its canonical root TI command. */
export function TechnicalCaseVendorReports({reports,onSaved,onBusyChange,onDirtyChange}:{reports:NonNullable<TechnicianData["caseVendorReports"]>;onSaved:()=>void;onBusyChange:(busy:boolean)=>void;onDirtyChange:(dirty:boolean)=>void}){
 const [busy,setBusy]=useState<Record<string,boolean>>({}),[dirty,setDirty]=useState<Record<string,boolean>>({});
 useEffect(()=>{onBusyChange(reports.some(report=>busy[report.issueId]));},[busy,reports,onBusyChange]);
 useEffect(()=>{onDirtyChange(reports.some(report=>dirty[report.issueId]));},[dirty,reports,onDirtyChange]);
 useEffect(()=>()=>{onBusyChange(false);onDirtyChange(false);},[onBusyChange,onDirtyChange]);
 const update=(setter:typeof setBusy,id:string,value:boolean)=>setter(current=>current[id]===value?current:{...current,[id]:value});
 return <section aria-label="Báo cáo NCC và nghiệm thu" className="mt-5 space-y-4 border-t border-slate-100 pt-4"><h3 className="text-sm font-semibold text-slate-950">Báo cáo NCC & nghiệm thu</h3>{reports.map(report=><VendorReportReview key={report.issueId} issueId={report.issueId} embedded scope="case" onSaved={onSaved} onBusyChange={value=>update(setBusy,report.issueId,value)} onDirtyChange={value=>update(setDirty,report.issueId,value)}/>)}</section>;
}
