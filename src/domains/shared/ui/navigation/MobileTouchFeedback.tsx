"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import styles from "./MobileTouchFeedback.module.css";

/** A short visual acknowledgement survives instant row navigation; never delays it. */
export function MobileTouchFeedback(){
 const [flash,setFlash]=useState<{id:number;left:number;top:number;width:number;height:number}|null>(null);
 const sequence=useRef(0);
 useEffect(()=>{
  let press:{row:HTMLElement;x:number;y:number;pointer:number}|null=null;
  const clear=()=>{press?.row.removeAttribute("data-mobile-pressed");press?.row.classList.remove(styles.pressed);press=null;};
  const down=(event:PointerEvent)=>{
   clear();if(!event.isPrimary||event.button!==0||!matchMedia("(max-width:760px)").matches)return;
   const target=event.target instanceof Element?event.target:null;
   if(target?.closest("input,textarea,select,[disabled],[aria-disabled=true]"))return;
   const row=target?.closest<HTMLElement>('[data-mobile-row],[data-work-row],[data-technician-row],[data-admin-rows] a,[data-admin-rows] button');
   if(!row)return;press={row,x:event.clientX,y:event.clientY,pointer:event.pointerId};row.setAttribute("data-mobile-pressed","true");row.classList.add(styles.pressed);
  };
  const move=(event:PointerEvent)=>{if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)clear();};
  const up=(event:PointerEvent)=>{
   if(!press||press.pointer!==event.pointerId)return;
   const chatRow=press.row.hasAttribute("data-mobile-row"),rect=press.row.getBoundingClientRect();clear();
   // A conversation opens in place: never paint its old row over the new thread.
   if(!chatRow&&rect.width&&rect.height)setFlash({id:++sequence.current,left:rect.left,top:rect.top,width:rect.width,height:rect.height});
  };
  document.addEventListener("pointerdown",down,true);document.addEventListener("pointermove",move,true);document.addEventListener("pointerup",up,true);document.addEventListener("pointercancel",clear,true);window.addEventListener("blur",clear);
  return()=>{clear();document.removeEventListener("pointerdown",down,true);document.removeEventListener("pointermove",move,true);document.removeEventListener("pointerup",up,true);document.removeEventListener("pointercancel",clear,true);window.removeEventListener("blur",clear);};
 },[]);
 useEffect(()=>{if(!flash)return;const timer=setTimeout(()=>setFlash(null),240);return()=>clearTimeout(timer);},[flash]);
 return flash?createPortal(<span key={flash.id} aria-hidden="true" data-mobile-touch-feedback className={styles.flash} style={{left:flash.left,top:flash.top,width:flash.width,height:flash.height}}/>,document.body):null;
}
