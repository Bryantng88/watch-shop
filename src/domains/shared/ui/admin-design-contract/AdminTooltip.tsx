"use client";
import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {ADMIN_UI_FOUNDATION as F} from "./admin-ui.foundation";
/** Read-only hover/focus preview; placement and colors share the admin contract. */
export function AdminTooltip({anchor,id,children,onShown}:{anchor:HTMLElement;id:string;children:ReactNode;onShown?:()=>void}){
 const ref=useRef<HTMLDivElement>(null),shown=useRef(onShown);shown.current=onShown;
 const [position,setPosition]=useState<{left:number;top:number}|null>(null);
 useLayoutEffect(()=>{const node=ref.current;if(!node)return;const place=()=>{const a=anchor.getBoundingClientRect(),b=node.getBoundingClientRect(),g=F.floating.viewportGutter;const left=a.left-b.width-F.floating.popoverGap>=g?a.left-b.width-F.floating.popoverGap:Math.max(g,Math.min(a.right+F.floating.popoverGap,innerWidth-b.width-g));setPosition({left,top:Math.max(g,Math.min(a.top,innerHeight-b.height-g))});};place();const observer=new ResizeObserver(place);observer.observe(node);window.addEventListener('resize',place);window.addEventListener('scroll',place,true);return()=>{observer.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};},[anchor]);
 useLayoutEffect(()=>{if(!position)return;const frame=requestAnimationFrame(()=>{if(document.visibilityState==='visible'&&ref.current?.isConnected&&ref.current.getBoundingClientRect().width)shown.current?.();});return()=>cancelAnimationFrame(frame);},[position]);
 return createPortal(<div ref={ref} id={id} role="tooltip" style={{position:'fixed',zIndex:F.layers.tooltip,width:F.floating.modalSmallWidth,maxWidth:`calc(100vw - ${F.floating.viewportGutter*2}px)`,maxHeight:'60dvh',overflow:'hidden',pointerEvents:'none',padding:F.floating.popoverPadding,borderRadius:F.radius.control,border:`1px solid ${F.colors.controlBorder}`,background:F.colors.softSurface,color:F.colors.body,boxShadow:'0 8px 24px rgb(0 0 0 / 18%)',left:position?.left??0,top:position?.top??0,visibility:position?'visible':'hidden'}}>{children}</div>,document.body);
}
