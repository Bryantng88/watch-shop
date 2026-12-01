import type { PersonalWorkDomain } from "./personal-work.types";
const legacyMediaTypes = new Set(["PHOTOGRAPHY", "IMAGE_PROCESSING", "CONTENT_REVIEW", "MEDIA_POST"]);
/** Compatibility only: keep existing task IDs/history while retiring the Media category. */
export function mediaWorkPresentation(domain: PersonalWorkDomain, workType: string | null) {
  const mediaWork = legacyMediaTypes.has(workType || "") || domain === "MEDIA" && workType !== "EVENT" && workType !== "CONTINUOUS";
  return {domain: domain === "MEDIA" ? "WATCHSHOP" as const : domain, mediaWork, workType: mediaWork ? "GENERAL_TASK" : workType};
}
export function legacyMediaWorkType(domain: PersonalWorkDomain, workType: string | null) {
  return mediaWorkPresentation(domain, workType).mediaWork ? legacyMediaTypes.has(workType || "") ? workType! : "IMAGE_PROCESSING" : null;
}
