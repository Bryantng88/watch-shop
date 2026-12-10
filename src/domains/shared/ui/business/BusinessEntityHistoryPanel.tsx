"use client";
import {useEffect,useState} from "react";
import {AdminButton} from "../admin-design-contract/AdminButton";
import {AdminListFooter} from "../admin-design-contract/AdminListFooter";
import {ActivityViewModelFeed} from "@/domains/task/ui/task-work/activity/ActivityFeed";
import type {TaskItemActivityViewModel} from "@/domains/task/server/activity";

/** Read-only history, without discussion, mentions, composer or read-marking calls. */
export function BusinessEntityHistoryPanel({type,id}:{type:string;id:string}){
 const [page,setPage]=useState(1),[retry,setRetry]=useState(0),[items,setItems]=useState<TaskItemActivityViewModel[]>([]),[pages,setPages]=useState(1),[total,setTotal]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{const c=new AbortController();setLoading(true);setError("");const query=new URLSearchParams({type,id,page:String(page)});void fetch(`/api/admin/business-entity-preview/activity?${query}`,{cache:"no-store",signal:c.signal}).then(async response=>{const result=await response.json();if(!response.ok)throw Error(result.error||"Chưa tải được lịch sử.");setItems(result.items||[]);setPages(Number(result.pagination?.totalPages||1));setTotal(Number(result.pagination?.total||result.items?.length||0));}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[type,id,page,retry]);
 return <section aria-label="Lịch sử hạng mục" className="space-y-3"><h4 className="text-sm font-semibold">Lịch sử hạng mục</h4>{loading?<p role="status" className="text-xs text-slate-500">Đang tải lịch sử…</p>:error?<p role="alert" className="text-sm text-rose-700">{error}<AdminButton variant="quiet" onClick={()=>setRetry(value=>value+1)}>Thử lại</AdminButton></p>:!items.length?<p className="text-xs text-slate-500">Chưa có lịch sử thao tác.</p>:<div className="[&_article]:rounded-none [&_article]:border-0 [&_article]:border-b [&_article]:border-slate-100 [&_article]:shadow-none"><ActivityViewModelFeed items={items} businessBindings={[]} queueItems={[]} mode="ALL" discussionEnabled={false}/></div>}{!loading&&pages>1&&<AdminListFooter total={total} unit="mốc" page={page} totalPages={pages} onPrevious={()=>setPage(value=>value-1)} onNext={()=>setPage(value=>value+1)}/>}</section>;
}
