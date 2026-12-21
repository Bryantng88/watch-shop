// app/api/auth/logout/route.ts
import {revokePresentedDevice,clearSessionCookies,assertSessionOrigin,SESSION_HEADERS} from "@/server/auth/device-session";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUserPermissions } from "@/server/auth/requirePermission";
import { prisma } from "@/server/db/client";

export async function POST(req: NextRequest) {
    try{assertSessionOrigin(req);}catch{return NextResponse.json({error:"Nguồn yêu cầu không hợp lệ."},{status:403,headers:SESSION_HEADERS});}
    const endpoint = req.cookies.get("ben_push_endpoint")?.value;
    if (endpoint) {
      const {user} = await getCurrentUserPermissions();
      if (user) await prisma.benPushSubscription.deleteMany({where:{userId:user.id,endpoint}});
    }
    await Promise.all([revokePresentedDevice(req.cookies,"STAFF"),revokePresentedDevice(req.cookies,"VENDOR")]);
    const res = NextResponse.json({ ok: true },{headers:SESSION_HEADERS});

    clearSessionCookies(res.cookies,"STAFF");clearSessionCookies(res.cookies,"VENDOR");
    res.cookies.set("ben_push_endpoint","",{path:"/",maxAge:0});
    return res;
}
