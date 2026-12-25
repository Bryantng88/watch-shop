"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { MobileBusinessPage, MobileBusinessHeader, MobileBusinessToolbar, useMobileBusinessControls } from "@/domains/shared/ui/navigation/MobileBusinessWorkspace";
import { MobileChatReturn } from "@/domains/shared/ui/navigation/MobileBusinessNavigation";
import { TECHNICAL_CASE_STAGES } from "../../shared/technical-cases";
import type { technicalCaseSearch } from "../../shared/technical-case-search";
import TechnicalCaseList from "../../ui/technical/TechnicalCaseList";

type Filters = ReturnType<typeof technicalCaseSearch>;
const selectClassName = "min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm";

export default function TechnicalCaseWorkspace({ initial }: { initial: Filters }) {
  const [state, setState] = useState(initial.state);
  const [query, setQuery] = useState(initial.q);
  const [draft, setDraft] = useState(initial.q);
  const [doneRange, setDoneRange] = useState(initial.doneRange);
  const [counts, setCounts] = useState<Record<string, number>>({});
  return <MobileBusinessPage activeFilters={!!query || state.scope !== "ALL" || state.attention !== "ALL"}>
    <MobileChatReturn />
    <MobileBusinessHeader title="Kỹ thuật" summary="Hồ sơ theo đồng hồ / phiếu dịch vụ" />
    <TechnicalCaseControls draft={draft} setDraft={setDraft} state={state} counts={counts} doneRange={doneRange} onDoneRange={setDoneRange}
      onSearch={()=>{setQuery(draft.trim().slice(0,150));setState(value=>({...value,page:1}));}}
      onChange={patch=>setState(value=>({...value,...patch,page:1}))}/>
    <TechnicalCaseList state={state} onStateChange={setState} query={query} doneRange={doneRange} onDoneRangeChange={setDoneRange}
      stageNavigation="external" onCountsChange={setCounts} onUpdated={()=>{}} />
  </MobileBusinessPage>;
}

function TechnicalCaseControls({ draft, setDraft, state, counts, doneRange, onDoneRange, onSearch, onChange }: {
  draft: string; setDraft: (value: string)=>void; state: Filters["state"]; counts: Record<string,number>;
  doneRange: Filters["doneRange"]; onDoneRange: (value: Filters["doneRange"])=>void;
  onSearch: ()=>void; onChange: (patch: Partial<Filters["state"]>)=>void;
}) {
  const { closeAfterSelection } = useMobileBusinessControls();
  return <MobileBusinessToolbar desktopInHeader>
    <form role="search" onSubmit={event=>{event.preventDefault();onSearch();closeAfterSelection();}} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200">
      <input aria-label="Tìm hồ sơ kỹ thuật" value={draft} onChange={event=>setDraft(event.target.value)} placeholder="Đồng hồ, SKU, mã phiếu…" className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-sm"/>
      <AdminButton type="submit" variant="quiet" iconOnly aria-label="Tìm hồ sơ"><Search size={16}/></AdminButton>
    </form>
    <div className="flex min-w-0 items-center gap-2">
      <select className={selectClassName} aria-label="Tình trạng hồ sơ kỹ thuật" value={state.scope} onChange={event=>{onChange({scope:event.target.value as Filters["state"]["scope"]});closeAfterSelection();}}>
        {TECHNICAL_CASE_STAGES.map(stage=><option key={stage.key} value={stage.key}>{stage.label}{counts[stage.key] === undefined ? "" : ` (${counts[stage.key]})`}</option>)}
      </select>
      <select className={selectClassName} aria-label="Sắp xếp hồ sơ kỹ thuật" value={state.sort} onChange={event=>{onChange({sort:event.target.value as Filters["state"]["sort"]});closeAfterSelection();}}>
        <option value="PRIORITY">Ưu tiên trước</option><option value="DUE">Hạn gần nhất</option><option value="UPDATED">Mới cập nhật</option>
      </select>
      {(state.scope === "ALL" || state.scope === "DONE") && <select className={selectClassName} aria-label="Thời gian đã xong" value={doneRange} onChange={event=>{onDoneRange(event.target.value as Filters["doneRange"]);closeAfterSelection();}}>
        <option value="14D">14 ngày</option><option value="30D">30 ngày</option><option value="ALL">Tất cả</option>
      </select>}
    </div>
  </MobileBusinessToolbar>;
}
