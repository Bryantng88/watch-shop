import styles from "./UnreadBadge.module.css";

/** Shared attention color and non-shrinking count geometry. */
export function UnreadBadge({count,label,dot=false,className=""}:{count:number;label:string;dot?:boolean;className?:string}) {
 if(!Number.isFinite(count)||count<=0)return null;
 return <span role="img" aria-label={label} title={label} data-unread-badge={dot?"dot":"count"} className={`${styles.badge} ${dot?styles.dot:""} ${className}`}>{dot?null:count>99?"99+":count}</span>;
}
