"use client";
import {useState} from "react";
import {AdminButton} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {useNotify} from "@/domains/shared/feedback/AppToastProvider";
import {notifyParentOfWorkspaceRefresh} from "@/domains/shared/ui/transitions/workspace-transition-outcome";
import styles from "./StorefrontVisibilityPanel.module.css";

export function StorefrontPriceControl({productId,showPrice,priceMayBeShown,onSaved}:{productId:string;showPrice:boolean;priceMayBeShown:boolean;onSaved:(value:boolean)=>void}){
 const [pending,setPending]=useState(false),notify=useNotify();
 async function change(){
  if(pending||!priceMayBeShown)return;
  const next=!showPrice;setPending(true);
  try{
   const response=await fetch(`/api/admin/watches/${productId}/storefront-publish`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({visibilityOnly:true,showPrice:next})});
   const result=await response.json().catch(()=>null);
   if(!response.ok)throw Error(result?.error||"Không thể cập nhật hiển thị giá.");
   onSaved(result?.data?.priceVisibility ? result.data.priceVisibility!=="HIDE" : next);
   notifyParentOfWorkspaceRefresh();
  }catch(error){notify.error({title:"Chưa thể cập nhật hiển thị giá",message:error instanceof Error?error.message:"Vui lòng thử lại."});}
  finally{setPending(false);}
 }
 return <div className={styles.priceControl} aria-busy={pending}>
  <span className={styles.hint}>{pending?"Đang lưu…":priceMayBeShown?"Hiển thị giá trên storefront":"Giữ hàng/đã bán: hiển thị Liên hệ"}</span>
  <AdminButton variant="contextual" type="button" role="switch" aria-label="Hiển thị giá bán" aria-checked={showPrice&&priceMayBeShown} disabled={pending||!priceMayBeShown} onClick={()=>void change()} className={styles.toggle}><span/></AdminButton>
 </div>;
}
