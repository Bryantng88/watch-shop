// app/api/admin/auth/login/route.ts
import {SESSION_HEADERS} from "@/server/auth/device-session";
import { NextResponse } from "next/server";
import { loginService } from "@/app/(admin)/admin/auth/_server/auth.service";

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const user = await loginService(body,req.headers.get("user-agent")||undefined);

        return NextResponse.json({ user },{headers:SESSION_HEADERS});
    } catch (e: unknown) {
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "Login failed" },
            { status: 401,headers:SESSION_HEADERS }
        );
    }
}
