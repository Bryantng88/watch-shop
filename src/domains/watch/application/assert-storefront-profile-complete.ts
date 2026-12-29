import type {DB} from "@/server/db/client";
import {Prisma} from "@prisma/client";
import {getWatchMediaWorkspaceContext} from "../server/media-work";

/** Publishing requires the saved profile completion receipt, not browser flags
 * or a nonempty spec. Called inside the publication transaction. */
export async function assertStorefrontProfileComplete(db:DB,productId:string){
 const context=await getWatchMediaWorkspaceContext(productId,db);
 if(!context)throw Error("Hoàn tất mục Thông tin trước khi bật hiển thị storefront.");
 const bindingIds=Array.from(new Set([context.bindingId,context.progressBindingId])).sort();
 await db.$queryRaw(Prisma.sql`SELECT id FROM "TaskExecution" WHERE id IN (${Prisma.join(bindingIds)}) ORDER BY id FOR UPDATE`);
 const current=await getWatchMediaWorkspaceContext(productId,db);
 if(current?.bindingId!==context.bindingId||current.progressBindingId!==context.progressBindingId||!current.parts.profile)throw Error("Hoàn tất mục Thông tin trước khi bật hiển thị storefront.");
}
