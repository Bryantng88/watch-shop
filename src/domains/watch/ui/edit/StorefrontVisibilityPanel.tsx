"use client";
import {type ReactNode,useRef,useState} from "react";
import {AdminButton, AdminDisclosureSummary} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import {useAppDialog} from "@/domains/shared/feedback/AppDialogProvider";
import styles from "./StorefrontVisibilityPanel.module.css";
type Props={compact?:boolean;actions?:ReactNode;checks:{label:string;ok:boolean}[];published:boolean;pending:boolean;dirty?:boolean;onPublishedChange:(value:boolean)=>void|Promise<void>};
export function StorefrontVisibilityPanel({checks,published,pending,dirty,onPublishedChange,compact=false,actions}:Props){
 const missing=checks.filter(check=>!check.ok);
 const dialog=useAppDialog(),inFlight=useRef(false),[confirming,setConfirming]=useState(false);
 async function change(){
  if(pending||inFlight.current||(!published&&missing.length))return;
  inFlight.current=true;setConfirming(true);
  try{
   const next=!published;
   const accepted=await dialog.confirm({title:next?"Bật hiển thị trên storefront?":"Ẩn sản phẩm khỏi storefront?",message:(next?"Khách sẽ xem được sản phẩm với thông tin và ảnh Cover đã lưu. Bạn chắc chắn muốn bật hiển thị?":"Sản phẩm sẽ được ẩn với khách. Thông tin và hình ảnh vẫn được giữ nguyên.")+(dirty?" Có thay đổi chưa lưu; thao tác này dùng dữ liệu đã lưu gần nhất.":""),confirmText:next?"Bật hiển thị":"Ẩn sản phẩm",cancelText:"Hủy"});
   if(accepted)await onPublishedChange(next);
  }finally{inFlight.current=false;setConfirming(false);}
 }
 return <section className={`${styles.panel} ${compact?styles.compact:""}`} aria-label="Hiển thị storefront" aria-busy={pending}>
  <div className={styles.heading}>{actions}<div className={styles.visibilityControl}><div><h3>Hiển thị trên storefront</h3><span className={styles.state}>{pending?'Đang cập nhật…':published?'Khách đang xem được sản phẩm':'Đang ẩn với khách'}</span></div><AdminButton variant="contextual" type="button" role="switch" aria-label="Hiển thị sản phẩm trên storefront" aria-checked={published} disabled={pending||confirming||(!published&&missing.length>0)} onClick={()=>void change()} className={styles.toggle}><span/></AdminButton></div></div>
  {missing.length>0?<p className={styles.missing}>Cần bổ sung: {missing.map(check=>check.label).join(', ')}.</p>:!dirty&&<p className={styles.hint}>Đã đủ điều kiện hiển thị.</p>}
  {dirty&&<p className={styles.hint}>Có thay đổi chưa lưu. Thao tác hiển thị sẽ dùng dữ liệu đã lưu gần nhất.</p>}
  <details className={styles.details}><AdminDisclosureSummary>Điều kiện hiển thị</AdminDisclosureSummary><ul>{checks.map(check=><li key={check.label}><span aria-hidden="true">{check.ok?'✓':'○'}</span><span>{check.label}</span><span className={check.ok?styles.hint:styles.missing}>{check.ok?'Đã có':'Cần bổ sung'}</span></li>)}</ul></details>
 </section>;
}
