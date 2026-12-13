"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import VendorTechnicalAccountPanel from "./VendorTechnicalAccountPanel";

export default function VendorTechnicalAccountAction({vendorId, vendorName, eligible, technicalEligible}: {vendorId:string;vendorName:string;eligible:boolean;technicalEligible?:boolean}) {
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
  return <>
    <AdminButton variant="secondary" density="compact" className="whitespace-nowrap" aria-haspopup="dialog" onClick={()=>setOpen(true)}>Tài khoản đăng nhập</AdminButton>
    {open && createPortal(<AdminFormDialog title={`Tài khoản đăng nhập · ${vendorName}`} busy={busy} onClose={()=>{if(!busy)setOpen(false);}}>
      <VendorTechnicalAccountPanel vendorId={vendorId} eligible={eligible} technicalEligible={technicalEligible} embedded onBusyChange={setBusy}/>
    </AdminFormDialog>,document.body)}
  </>;
}
