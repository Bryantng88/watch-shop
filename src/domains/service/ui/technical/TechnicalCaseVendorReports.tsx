"use client";
import {AdminGroupedPanel} from "@/domains/shared/ui/admin-design-contract/AdminGroupedPanel";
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
 return <div className="mt-5"><AdminGroupedPanel title="Báo cáo NCC & nghiệm thu" label="Báo cáo NCC và nghiệm thu">{reports.map(report=><VendorReportReview key={report.issueId} issueId={report.issueId} embedded scope="case" onSaved={onSaved} onBusyChange={value=>update(setBusy,report.issueId,value)} onDirtyChange={value=>update(setDirty,report.issueId,value)}/>)}</AdminGroupedPanel></div>;
}
