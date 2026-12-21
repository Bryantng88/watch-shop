import {ADMIN_UI_FOUNDATION as f} from "@/domains/shared/ui/admin-design-contract/admin-ui.foundation";
/** A stable identity for system updates, distinct from personal/group avatars. */
export function NotificationAvatar({className}:{className?:string}){
 return <svg viewBox="0 0 64 64" width="100%" height="100%" className={className} aria-hidden="true" focusable="false">
  <circle cx="32" cy="32" r="32" fill={f.colors.link}/>
  <rect x="19" y="13" width="31" height="28" rx="6" fill="white" opacity=".3"/>
  <rect x="13" y="20" width="36" height="30" rx="7" fill="white"/>
  <path d="M20 29h22M20 35h17M20 41h10" fill="none" stroke={f.colors.link} strokeWidth="3" strokeLinecap="round"/>
  <circle cx="47" cy="17" r="7" fill={f.colors.successDot} stroke="white" strokeWidth="3"/>
 </svg>;
}
