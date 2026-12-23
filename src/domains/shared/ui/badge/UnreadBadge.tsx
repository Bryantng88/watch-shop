import styles from "./UnreadBadge.module.css";

/** Shared attention color and non-shrinking count geometry. */
export function UnreadBadge({count,label,dot=false,className="",tone="default"}:{count:number;label:string;dot?:boolean;tone?:"default"|"attention";className?:string}) {
 if(!Number.isFinite(count)||count<=0)return null;
 return <span role="img" aria-label={label} title={label} data-unread-badge={dot?"dot":"count"} className={`${styles.badge} ${dot?styles.dot:""} ${tone==="attention"?styles.attention:""} ${className}`}>{dot?null:count>99?"99+":count}</span>;
}
