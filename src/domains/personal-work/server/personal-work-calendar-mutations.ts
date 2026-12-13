import { updatePersonalWorkItem, finalizePersonalWorkChecklist } from "./personal-work.service";
import { prisma } from "@/server/db/client";
import { deletePersonalTaskFromGoogle } from "./google-calendar.service";
import type { CalendarSaveResult } from "../shared/calendar-save-result";

export async function cleanupCancelledPersonalCalendar(taskItemId:string):Promise<CalendarSaveResult>{
  const links=await prisma.personalTaskCalendarLink.findMany({where:{taskItemId,taskItem:{status:"CANCELLED"}},select:{userId:true}});
  let failed=false;
  for(const link of links){try{await deletePersonalTaskFromGoogle(link.userId,taskItemId);}catch{failed=true;await prisma.personalTaskCalendarLink.updateMany({where:{taskItemId,userId:link.userId},data:{syncHash:"CANCELLED_PENDING_DELETE"}});}}
  return {ok:true,calendarSync:failed?"FAILED":links.length?"SYNCED":"NOT_LINKED"};
}

export async function updatePersonalWorkWithCalendar(input: Parameters<typeof updatePersonalWorkItem>[0], auth: unknown) {
  const result=await updatePersonalWorkItem(input, auth);
  return {ok:true as const,calendarSync:result.calendarQueued?"QUEUED" as const:"NOT_LINKED" as const};
}

export async function finalizePersonalWorkWithCalendar(taskItemId: string, auth: unknown) {
  await finalizePersonalWorkChecklist(taskItemId, auth);
  return syncChecklistParentCalendar(taskItemId);
}

// Child schedule is authoritative. Update existing links without creating new calendars.
export async function syncChecklistParentCalendar(taskItemId:string):Promise<CalendarSaveResult> {
  const queued=await prisma.personalCalendarSyncDelivery.count({where:{taskItemId}});
  return {ok:true,calendarSync:queued?"QUEUED":"NOT_LINKED"};
}
