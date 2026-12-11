import { prisma, type DB } from "@/server/db/client";

/** Reuse the assessment's overall technical note; leave customer instructions and TI notes intact. */
export async function saveTechnicalCaseNote(input:{assessmentId:string;serviceRequestId:string;originalNote:string;note:string},db:DB=prisma){
 const result=await db.technicalAssessment.updateMany({where:{id:input.assessmentId,serviceRequestId:input.serviceRequestId,...(input.originalNote===""?{OR:[{conclusion:null},{conclusion:""}]}:{conclusion:input.originalNote})},data:{conclusion:input.note.trim()||null,updatedAt:new Date()}});
 if(result.count!==1)throw new Error("Ghi chú chung đã thay đổi. Tải lại phiếu và kiểm tra trước khi lưu.");
}
