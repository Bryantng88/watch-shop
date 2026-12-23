import {UserAvatarError} from "@/domains/user/shared/user-avatar";
import {Prisma} from "@prisma/client";
import {ZodError} from "zod";
import { NextResponse } from "next/server";
import {ChatError} from "@/domains/internal-chat/server/chat-access";

import { updateUserService } from "@/app/(admin)/admin/users/_server/user.service";
import { PERMISSIONS } from "@/constants/permissions";
import { requireAnyPermissionApi } from "@/server/auth/requirePermissionApi";

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const auth = await requireAnyPermissionApi([PERMISSIONS.USER_UPDATE, PERMISSIONS.USER_MANAGE]);
    if (auth instanceof Response) return auth;

    const { id } = await params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
        return NextResponse.json({ message: "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    if (id === auth.id && body.isActive === false) {
        return NextResponse.json(
            { message: "Bạn không thể tự vô hiệu hóa tài khoản đang đăng nhập" },
            { status: 400 }
        );
    }

    try {
        const user = await updateUserService(id, body,auth);
        return NextResponse.json({ success: true, user });
    } catch (error) {
        if(error instanceof UserAvatarError)return NextResponse.json({message:error.message},{status:error.status});
        if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")return NextResponse.json({message:"Email hoặc tên đăng nhập đã được sử dụng"},{status:409});
        if(error instanceof ZodError)return NextResponse.json({message:error.issues[0]?.message||"Dữ liệu không hợp lệ"},{status:400});
        if(error instanceof ChatError)return NextResponse.json({message:error.message},{status:error.status});
        const code = error instanceof Error ? error.message : "UPDATE_FAILED";
        const status = ["EMAIL_EXISTS","USERNAME_EXISTS"].includes(code) ? 409 : 400;
        const messages: Record<string, string> = {
            EMAIL_EXISTS: "Email đã được sử dụng",
            USERNAME_EXISTS: "Tên đăng nhập đã được sử dụng",
            PASSWORD_TOO_SHORT: "Mật khẩu mới phải có ít nhất 8 ký tự",
            ROLE_REQUIRED: "Người dùng phải có ít nhất một role",
        };
        return NextResponse.json({ message: messages[code] ?? "Không thể cập nhật người dùng" }, { status });
    }
}

