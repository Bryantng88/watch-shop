import type { PersonalWorkCategory } from "./personal-work.types";

/** Classification presets, not permission grants or workflow dispatch definitions. */
export const WATCHSHOP_WORK_KINDS: PersonalWorkCategory[] = [
  {key:"WATCHSHOP_MEDIA",label:"Xử lý media",color:"#8b5cf6",domain:"WATCHSHOP",parentKey:"WATCHSHOP",isDefault:false,isBuiltin:true},
  {key:"WATCHSHOP_ORDER",label:"Xử lý đơn hàng",color:"#2563eb",domain:"WATCHSHOP",parentKey:"WATCHSHOP",isDefault:false,isBuiltin:true},
];
export function watchShopWorkKind(key:string) { return WATCHSHOP_WORK_KINDS.find(kind=>kind.key===key); }
