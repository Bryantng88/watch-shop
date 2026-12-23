/** Technical status signals; personal Ben permission requests stay in the user inbox. */
export const SYSTEM_HEALTH_PREFIXES=["SYSTEM_","JOB_"] as const;
export const isSystemHealthType=(type:string)=>SYSTEM_HEALTH_PREFIXES.some(prefix=>type.toUpperCase().startsWith(prefix));
