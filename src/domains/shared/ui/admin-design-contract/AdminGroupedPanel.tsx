import {Children,type ReactNode} from "react";
import {ChevronDown} from "lucide-react";
import {AdminDisclosureSummary} from "./AdminButton";
import {ADMIN_UI_FOUNDATION as f} from "./admin-ui.foundation";

/** Standalone grouped detail surface, including inside an existing workspace dialog. */
export function AdminGroupedPanel({title,label=title,children,meta,header,className,layout="default",open=true,onToggle}:{title:string;label?:string;children:ReactNode;meta?:ReactNode;header?:ReactNode;className?:string;layout?:"default"|"rows";open?:boolean;onToggle?:(open:boolean)=>void}){
 const hasMeta=meta!==undefined&&meta!==null;
 const panelStyle={border:`${f.border.hairline}px solid ${f.colors.controlBorder}`,borderRadius:f.radius.surface,background:f.colors.softSurface};
 const hasBody=Children.toArray(children).length>0;
 const headerStyle={background:f.colors.canvas,borderBottom:hasBody&&(!onToggle||open)?`${f.border.hairline}px solid ${f.colors.divider}`:"none"};
 const heading=<><h3 className="min-w-0 text-sm font-semibold" style={{color:f.colors.text}}>{title}</h3>{hasMeta&&<span className="ml-auto shrink-0 text-xs font-normal" style={{color:f.colors.muted}}>{meta}</span>}{onToggle&&<ChevronDown size={16} aria-hidden="true" className="shrink-0" style={{color:f.colors.muted,transform:open?"rotate(180deg)":undefined}}/>}</>;
 const body=<div data-admin-grouped-body={layout} className={layout==="rows"?"min-w-0":"space-y-4 p-4"}>{children}</div>;
 const classes=["min-w-0 overflow-hidden",className].filter(Boolean).join(" ");
 if(onToggle)return <details data-admin-form-panel aria-label={label} className={classes} style={panelStyle} open={open} onToggle={event=>onToggle(event.currentTarget.open)}>
  <AdminDisclosureSummary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden" style={headerStyle}>{heading}</AdminDisclosureSummary>
  {body}
 </details>;
 return <section data-admin-form-panel aria-label={label} className={classes} style={panelStyle}>
  <header className={hasMeta?"flex items-center gap-3 px-4 py-3":"px-4 py-3"} style={headerStyle}>{header??heading}</header>
  {body}
 </section>;
}
