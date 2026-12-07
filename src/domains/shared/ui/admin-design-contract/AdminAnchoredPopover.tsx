"use client";
import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {ADMIN_UI_FOUNDATION as F} from "./admin-ui.foundation";

/** Nonmodal anchored content: native tab order, outside/Escape dismissal and viewport collision. */
export function AdminAnchoredPopover({anchor,id,label,onClose,children,width=384}:{
 anchor:HTMLElement;id:string;label:string;onClose:(restoreFocus?:boolean)=>void;children:ReactNode;width?:number;
}) {
 const panel=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState<{left:number;top:number}|null>(null);
 useLayoutEffect(()=>{
  const node=panel.current;if(!node)return;
  const gutter=F.floating.viewportGutter;
  const place=()=>{
   const a=anchor.getBoundingClientRect(),box=node.getBoundingClientRect();
   const below=a.bottom+F.floating.popoverGap;
   const top=below+box.height<=innerHeight-gutter?below:Math.max(gutter,a.top-box.height-F.floating.popoverGap);
   setPosition({left:Math.max(gutter,Math.min(a.right-box.width,innerWidth-box.width-gutter)),top});
  };
  place();node.focus({preventScroll:true});
  const outside=(event:PointerEvent|FocusEvent)=>{if(event.target instanceof Node&&!node.contains(event.target)&&!anchor.contains(event.target))onClose(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();onClose(true);}};
  const scroll=(event:Event)=>{if(event.target instanceof Node&&!node.contains(event.target)){const rect=anchor.getBoundingClientRect();if(rect.bottom<0||rect.top>innerHeight)onClose(false);else place();}};
  const observer=new ResizeObserver(place);observer.observe(node);
  document.addEventListener("pointerdown",outside);document.addEventListener("focusin",outside);document.addEventListener("keydown",escape);
  window.addEventListener("resize",place);window.addEventListener("scroll",scroll,true);
  return()=>{observer.disconnect();document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",outside);document.removeEventListener("keydown",escape);window.removeEventListener("resize",place);window.removeEventListener("scroll",scroll,true);};
 },[anchor,onClose]);
 return createPortal(<div id={id} ref={panel} role="dialog" aria-modal="false" aria-label={label} tabIndex={-1}
  className="flex flex-col overflow-hidden border border-slate-200 bg-white text-slate-900 shadow-lg outline-none"
  style={{position:"fixed",zIndex:F.layers.dialogPopover,width,maxWidth:`calc(100vw - ${2*F.floating.viewportGutter}px)`,maxHeight:`calc(100dvh - ${2*F.floating.viewportGutter}px)`,borderRadius:F.radius.floating,left:position?.left??0,top:position?.top??0,visibility:position?"visible":"hidden"}}>{children}</div>,document.body);
}
