// app/(admin)/admin/auth/_server/auth.service.ts
"use server";

import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import * as authRepo from "./auth.repo";
import { authSessionMaxAge, createAuthToken, createVendorAuthToken } from "@/server/auth/auth-token";
import { isAuthCookieSecure } from "@/server/auth/auth-cookie";

const loginInput = z.object({
    identifier: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    password: z.string().min(1),
    rememberDevice: z.boolean().optional().default(false),
}).strict().refine(value => Boolean(value.identifier || value.email), "Nhập tên đăng nhập.");

async function authenticate(rawInput: unknown, vendorOnly: boolean) {
    const parsed = loginInput.safeParse(rawInput);
    if (!parsed.success) throw new Error("Thông tin đăng nhập không hợp lệ");
    const input = parsed.data;
    const user = await authRepo.findUserByLogin(input.identifier || input.email!);
    if (!user || !user.isActive || !user.passwordHash || (vendorOnly && !user.vendorTechnicalAccount)) {
        throw new Error("Tên đăng nhập hoặc mật khẩu không đúng");
    }

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
        throw new Error("mật khẩu không đúng");
    }

    if (user.vendorTechnicalAccount && (!user.vendorTechnicalAccount.isActive || !user.vendorTechnicalAccount.vendor.isActive || !hasVendorTechnicalRole(user.vendorTechnicalAccount.vendor)
        || !user.roles.some(role => role.permissions.some(permission => permission.code === "VENDOR_TECHNICAL_ACCESS"))))
        throw new Error("Tài khoản kỹ thuật không còn quyền truy cập.");

    // Keep the signed expiry and persistent cookie lifetime aligned.
    const cookieStore = await cookies();

    const external = Boolean(user.vendorTechnicalAccount);
    cookieStore.set(external ? "auth_token" : "vendor_auth_token", "", { path: "/", maxAge: 0 });
    cookieStore.set(external ? "vendor_auth_token" : "auth_token", (external ? createVendorAuthToken : createAuthToken)(user.id, Date.now(), input.rememberDevice), {
        httpOnly: true,
        sameSite: "lax",
        secure: isAuthCookieSecure(),
        path: "/",
        maxAge: authSessionMaxAge(input.rememberDevice),
    });


    await authRepo.updateLastLogin(user.id);

    return {
        id: user.id,
        email: user.email,
        name: user.name,
        roles: user.vendorTechnicalAccount ? ["EXTERNAL_VENDOR_TECHNICIAN"] : user.roles.map(r => r.name),
        homePath: user.vendorTechnicalAccount ? "/vendor/technical" : "/admin/dashboard",
    };
}


export async function loginService(rawInput: unknown) {
    return authenticate(rawInput, process.env.APP_SURFACE === "vendor");
}

/** Separate public authentication boundary: never issues a staff session. */
export async function vendorLoginService(rawInput: unknown) {
    return authenticate(rawInput, true);
}
