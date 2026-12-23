import type {DB} from "@/server/db/client";
import {getWatchMediaWorkspaceContext} from "../server/media-work";

/** Publishing requires the saved profile completion receipt, not browser flags
 * or a nonempty spec. Called inside the publication transaction. */
export async function assertStorefrontProfileComplete(db:DB,productId:string){
 const context=await getWatchMediaWorkspaceContext(productId,db);
 if(!context)throw Error("Hoàn tất mục Thông tin trước khi bật hiển thị storefront.");
 await db.$queryRaw`SELECT id FROM "TaskExecution" WHERE id=${context.bindingId} FOR UPDATE`;
 const current=await getWatchMediaWorkspaceContext(productId,db);
 if(current?.bindingId!==context.bindingId||!current.parts.profile)throw Error("Hoàn tất mục Thông tin trước khi bật hiển thị storefront.");
}
