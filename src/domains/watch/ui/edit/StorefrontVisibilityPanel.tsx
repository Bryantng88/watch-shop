"use client";
import {AdminButton, AdminDisclosureSummary} from "@/domains/shared/ui/admin-design-contract/AdminButton";
import styles from "./StorefrontVisibilityPanel.module.css";
type Props={checks:{label:string;ok:boolean}[];showPrice:boolean;priceMayBeShown:boolean;published:boolean;pending:boolean;dirty?:boolean;onPriceChange:(value:boolean)=>void;onPublishedChange:(value:boolean)=>void};
export function StorefrontVisibilityPanel({checks,showPrice,priceMayBeShown,published,pending,dirty,onPriceChange,onPublishedChange}:Props){
 const missing=checks.filter(check=>!check.ok);
 return <section className={styles.panel} aria-label="Hiển thị storefront" aria-busy={pending}>
  <div className={styles.heading}><h3>Hiển thị trên website</h3><span className={styles.state}>{pending?'Đang cập nhật…':published?'Đang hiển thị':'Đang ẩn'}</span></div>
  {missing.length>0?<p className={styles.missing}>Cần bổ sung: {missing.map(check=>check.label).join(', ')}.</p>:<p className={styles.hint}>Đã đủ điều kiện hiển thị.</p>}
  <div className={styles.settings}>
   <div className={styles.setting}><div><span className={styles.label}>Hiển thị sản phẩm</span><p className={styles.hint}>Cho phép khách xem trên storefront.</p></div><AdminButton variant="contextual" type="button" role="switch" aria-label="Hiển thị sản phẩm trên storefront" aria-checked={published} disabled={pending} onClick={()=>onPublishedChange(!published)} className={styles.toggle}><span/></AdminButton></div>
   <div className={styles.setting}><div><span className={styles.label}>Hiển thị giá bán</span><p className={styles.hint}>{priceMayBeShown?'Tắt để hiển thị “Liên hệ”.':'Watch giữ hàng/đã bán luôn hiển thị “Liên hệ”.'}</p></div><AdminButton variant="contextual" type="button" role="switch" aria-label="Hiển thị giá bán" aria-checked={showPrice} disabled={pending||!priceMayBeShown} onClick={()=>onPriceChange(!showPrice)} className={styles.toggle}><span/></AdminButton></div>
  </div>
  {dirty&&<p className={styles.hint}>Có thay đổi chưa lưu. Thao tác hiển thị sẽ dùng dữ liệu đã lưu gần nhất.</p>}
  <details className={styles.details}><AdminDisclosureSummary>Điều kiện hiển thị</AdminDisclosureSummary><ul>{checks.map(check=><li key={check.label}><span aria-hidden="true">{check.ok?'✓':'○'}</span><span>{check.label}</span><span className={check.ok?styles.hint:styles.missing}>{check.ok?'Đã có':'Cần bổ sung'}</span></li>)}</ul></details>
 </section>;
}
