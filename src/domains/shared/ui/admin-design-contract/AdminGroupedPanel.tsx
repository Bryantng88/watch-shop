import type {ReactNode} from "react";
import {ADMIN_UI_FOUNDATION as f} from "./admin-ui.foundation";

/** Standalone grouped detail surface, including inside an existing workspace dialog. */
export function AdminGroupedPanel({title,label=title,children}:{title:string;label?:string;children:ReactNode}){
 return <section data-admin-form-panel aria-label={label} className="min-w-0 overflow-hidden" style={{border:`${f.border.hairline}px solid ${f.colors.controlBorder}`,borderRadius:f.radius.surface,background:f.colors.softSurface}}>
  <header className="px-4 py-3" style={{background:f.colors.canvas,borderBottom:`${f.border.hairline}px solid ${f.colors.divider}`}}><h3 className="text-sm font-semibold" style={{color:f.colors.text}}>{title}</h3></header>
  <div className="space-y-4 p-4">{children}</div>
 </section>;
}
