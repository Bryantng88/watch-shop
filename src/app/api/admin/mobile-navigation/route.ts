import { NextResponse } from "next/server";
import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { getMobileNavigationCounts } from "@/domains/admin-home/application/mobile-navigation-counts.query";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie"};
export async function GET(){
 const {user}=await getCurrentUserPermissions();
 if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401,headers});
 return NextResponse.json(await getMobileNavigationCounts(user),{headers});
}
