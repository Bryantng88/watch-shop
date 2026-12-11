"use client";
import type { PersonalWorkCategory } from "../shared/personal-work.types";

/** A named/color-coded checklist kind within WatchShop, separate from its parent group. */
export function PersonalWorkKindSelect({categories,categoryKey,onChange,disabled=false,compact=false}:{categories:PersonalWorkCategory[];categoryKey:string;onChange:(key:string)=>void;disabled?:boolean;compact?:boolean}) {
  const selected=categories.find(category=>category.key===categoryKey);
  if((selected?.parentKey || categoryKey)!=="WATCHSHOP")return null;
  return <label className={compact?"block min-w-0 text-xs text-slate-600":"block space-y-1.5 text-xs text-slate-600"}><span className={compact?"sr-only":undefined}>Dạng việc</span>
    <select aria-label="Dạng việc" title="Dạng việc" value={selected?.parentKey?categoryKey:"WATCHSHOP"} disabled={disabled} onChange={event=>onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
      <option value="WATCHSHOP">Việc chung</option>
      {categories.filter(category=>category.parentKey==="WATCHSHOP").map(category=><option key={category.key} value={category.key}>{category.label}</option>)}
    </select>
  </label>;
}
