import {Prisma} from "@prisma/client";
import { ZodError } from "zod";
import {ChatError} from "@/domains/internal-chat/server/chat-access";
// app/api/admin/users/route.ts
import { NextResponse } from "next/server";

import { PERMISSIONS } from "@/constants/permissions";
import { requireAnyPermissionApi } from "@/server/auth/requirePermissionApi";
import { createAdminUser } from "@/app/(admin)/admin/users/_server/user.service";

export async function POST(req: Request) {
    const auth = await requireAnyPermissionApi([PERMISSIONS.USER_CREATE, PERMISSIONS.USER_MANAGE]);
    if (auth instanceof Response) return auth;

    try {
        const body = await req.json();
        const user = await createAdminUser(body,auth);

        return NextResponse.json(user, { status: 201 });
    } catch (err: unknown) {
        if(err instanceof Prisma.PrismaClientKnownRequestError&&err.code==="P2002")return NextResponse.json({message:"Email hoặc tên đăng nhập đã được sử dụng"},{status:409});
        if(err instanceof ChatError)return NextResponse.json({message:err.message},{status:err.status});
        if (err instanceof ZodError) return NextResponse.json({message:err.issues[0]?.message || "Dữ liệu không hợp lệ"},{status:400});
        console.error("CREATE_USER_ERROR:", err);
        const errorMessage=err instanceof Error?err.message:String(err);

        if (errorMessage === "EMAIL_EXISTS" || errorMessage === "Email đã tồn tại") {
            return NextResponse.json({ message: "Email đã tồn tại" }, { status: 409 });
        }

        if (errorMessage === "USERNAME_EXISTS") return NextResponse.json({message:"Tên đăng nhập đã được sử dụng"},{status:409});
        if (errorMessage === "INVALID_INPUT") {
            return NextResponse.json({ message: "Thiếu dữ liệu bắt buộc" }, { status: 400 });
        }

        return NextResponse.json(
            { message: "Create user failed", detail: errorMessage ?? String(err) },
            { status: 500 }
        );
    }
}

