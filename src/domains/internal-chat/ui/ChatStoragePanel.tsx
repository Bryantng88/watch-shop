"use client";
import {useEffect,useState} from "react";
import type {ChatStorageSummary} from "../shared/chat.types";
import styles from "./InternalChat.module.css";
const size=(n:number)=>new Intl.NumberFormat("vi-VN",{maximumFractionDigits:1}).format(n/1024/1024)+" MB";
export function ChatStoragePanel({load}:{load:()=>Promise<ChatStorageSummary>}) {
 const [data,setData]=useState<ChatStorageSummary|null>(null),[error,setError]=useState("");
 useEffect(()=>{let live=true;void load().then(r=>{if(live)setData(r);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[load]);
 return <div className={styles.refFields}>{data?<><div className={styles.storageFacts}><div><small>Dung lượng tệp ghi nhận</small><strong>{size(data.bytes)}</strong><span>{data.files} tệp</span></div><div><small>Tệp chưa gửi</small><strong>{size(data.pendingBytes)}</strong><span>{data.pendingFiles} tệp</span></div></div><p>{data.expiredDrafts} tệp nháp hết hạn · {data.queuedDeletions} tệp chờ dọn hoặc thử lại.</p><ul className={styles.hint}><li>Giữ nguyên tin nhắn và tệp đã gửi.</li><li>Nháp chưa gửi: {data.policy.draftRetentionDays} ngày. Upload dở: {data.policy.unfinishedUploadHours} giờ.</li><li>Giới hạn nháp mỗi tài khoản: {size(data.policy.pendingBytesPerUser)}.</li><li>Dọn tệp qua tác vụ bảo trì có retry; không xóa tệp đã gửi.</li></ul><p className={styles.hint}>Đây là thống kê dung lượng tệp, không phải xác nhận backup. Phục hồi phải kiểm tra cả database và kho tệp bằng công cụ đối soát.</p></>:<p role="status">{error||"Đang tải dung lượng…"}</p>}</div>;
}
