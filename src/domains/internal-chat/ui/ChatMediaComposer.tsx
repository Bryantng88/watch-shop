"use client";
import { CHAT_ATTACHMENT_LIMIT } from "../shared/chat-limits";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import Image from "next/image";
import { X, RotateCcw } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { prepareWorkImageUpload } from "@/domains/work-media/ui/prepare-work-image-upload";
import styles from "./InternalChat.module.css";
export type ChatMediaHandle = { camera:()=>void; choose:()=>void; add:(files:File[])=>void };
type Pending = {id:string;file:File;url:string|null;status:string;error:boolean;prepared?:File;active?:boolean};
type Queue = {pending:{current:Pending[]};running:{current:boolean};listeners:Set<()=>void>};
const queues = new WeakMap<object,Map<string,Queue>>();
function mediaQueue(scope:object,id:string){let rooms=queues.get(scope);if(!rooms){rooms=new Map();queues.set(scope,rooms);}let queue=rooms.get(id);if(!queue){queue={pending:{current:[]},running:{current:false},listeners:new Set()};rooms.set(id,queue);}return queue;}
/** Uses the existing work-media optimization and chat's private Media storage adapter. */
export const ChatMediaComposer = forwardRef<ChatMediaHandle,{
  scope:object;conversationId:string;count:number;disabled:boolean;upload:(file:File,uploadId:string)=>Promise<unknown>;
  onBusy:(busy:boolean)=>void;onError:(error:string)=>void;
}>(function ChatMediaComposer({scope,conversationId,count,disabled,upload,onBusy,onError},ref){
  const camera=useRef<HTMLInputElement>(null),library=useRef<HTMLInputElement>(null);
  const queue=mediaQueue(scope,conversationId),pending=queue.pending,running=queue.running;
  const [,render]=useState(0);
  const callbacks=useRef({upload,onBusy,onError,count,disabled});callbacks.current={upload,onBusy,onError,count,disabled};
  const update=()=>{for(const listener of queue.listeners)listener();};
  useEffect(()=>{const listener=()=>{render(n=>n+1);callbacks.current.onBusy(queue.pending.current.length>0);};queue.listeners.add(listener);callbacks.current.onBusy(queue.pending.current.length>0);return()=>{queue.listeners.delete(listener);};},[queue]);
  async function drain(){
    if(running.current)return;running.current=true;
    let prepareTail=Promise.resolve();
    async function worker(){for(;;){const row=pending.current.find(r=>!r.error&&!r.active);if(!row)break;row.active=true;
      const previousPreparation=prepareTail;let releasePreparation!:()=>void;
      prepareTail=new Promise<void>(resolve=>{releasePreparation=resolve;});
      try {
        // One canvas at a time, preserving picker order before overlapping I/O.
        await previousPreparation;
        row.status="Đang chuẩn bị…";update();
        row.prepared ||= row.file.type.startsWith("image/") ? await prepareWorkImageUpload(row.file) : row.file;
        row.status="Đang tải…";update();
        const uploading=callbacks.current.upload(row.prepared,row.id);
        releasePreparation();
        await uploading;
        if(row.url)URL.revokeObjectURL(row.url);
        pending.current=pending.current.filter(r=>r.id!==row.id);
      } catch(error){row.error=true;row.status=error instanceof Error?error.message:"Chưa tải được. Hãy thử lại.";}finally{releasePreparation();row.active=false;}
      update();
    }}
    // Bound concurrency: overlap network uploads without flooding a phone/NAS.
    try {await Promise.all([worker(),worker()]);}finally {running.current=false;update();}
  }
  function add(files:File[]){
    if(callbacks.current.disabled)return;
    if(running.current){callbacks.current.onError("Đang tải ảnh. Bạn có thể chọn thêm khi lượt này hoàn tất.");return;}
    const slots=Math.max(0,CHAT_ATTACHMENT_LIMIT-callbacks.current.count-pending.current.length);
    if(files.length>slots)callbacks.current.onError(`Mỗi tin nhắn tối đa ${CHAT_ATTACHMENT_LIMIT} ảnh hoặc tệp. Các tệp vượt giới hạn chưa được thêm.`);
    for(const file of files.slice(0,slots)){
      if(!file.size||file.size>10*1024*1024){callbacks.current.onError(`${file.name}: tối đa 10 MB mỗi ảnh/tệp.`);continue;}
      pending.current.push({id:crypto.randomUUID(),file,url:file.type.startsWith("image/")?URL.createObjectURL(file):null,status:"Đang chờ…",error:false});
    }
    update();void drain();
  }
  useImperativeHandle(ref,()=>({camera:()=>camera.current?.click(),choose:()=>library.current?.click(),add}));
  return <>
    {pending.current.length>0&&<div className={styles.mediaQueue} aria-label="Ảnh và tệp đang chuẩn bị">
      {pending.current.map(row=><div className={styles.mediaPending} key={row.id}>
        {row.url&&<Image src={row.url} alt={row.file.name} width={72} height={72} unoptimized/>}
        <span className={styles.mediaProgress} role="status">{row.status}</span>
        {row.error&&<div className={styles.mediaRetry}>
          <AdminButton variant="contextual" density="compact" aria-label={`Thử tải lại ${row.file.name}`} onClick={()=>{row.error=false;void drain();}}><RotateCcw size={16}/></AdminButton>
          <AdminButton variant="contextual" density="compact" aria-label={`Bỏ ảnh lỗi ${row.file.name}`} onClick={()=>{if(row.url)URL.revokeObjectURL(row.url);pending.current=pending.current.filter(r=>r.id!==row.id);update();}}><X size={16}/></AdminButton>
        </div>}
      </div>)}
    </div>}
    <input ref={camera} aria-label="Chụp ảnh bằng camera" type="file" accept="image/*" capture="environment" hidden onChange={e=>{add(Array.from(e.target.files||[]));e.target.value="";}}/>
    <input ref={library} aria-label="Chọn ảnh hoặc tệp" type="file" multiple accept="image/jpeg,image/png,image/webp,.pdf,.docx,.xlsx" hidden onChange={e=>{add(Array.from(e.target.files||[]));e.target.value="";}}/>
  </>;
});
