// app/(admin)/admin/auth/_server/auth.service.ts
"use server";

import { vendorPortalCapabilities, vendorPortalHome } from "@/domains/vendor/shared/vendor-portal-capabilities";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import * as authRepo from "./auth.repo";
import { authSessionMaxAge, createAuthToken, createVendorAuthToken } from "@/server/auth/auth-token";
import {issueDeviceSession,revokePresentedDevice,clearSessionCookies,writeDeviceCookie} from "@/server/auth/device-session";
import { isAuthCookieSecure } from "@/server/auth/auth-cookie";

const loginInput = z.object({
    identifier: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    password: z.string().min(1),
    rememberDevice: z.boolean().optional().default(false),
}).strict().refine(value => Boolean(value.identifier || value.email), "Nhập tên đăng nhập.");

async function authenticate(rawInput: unknown, vendorOnly: boolean, userAgent?:string) {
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

    const access = vendorPortalCapabilities(user.vendorTechnicalAccount, user.roles, user.isActive);
    if (user.vendorTechnicalAccount && !access.technical && !access.reconciliation)
        throw new Error("Tài khoản đối tác không còn quyền truy cập.");

    // Remembered devices use revocable server sessions; opt-out keeps the short session.
    const cookieStore = await cookies();

    const external = Boolean(user.vendorTechnicalAccount);
    await Promise.all([revokePresentedDevice(cookieStore,"STAFF"),revokePresentedDevice(cookieStore,"VENDOR")]);
    clearSessionCookies(cookieStore,"STAFF");clearSessionCookies(cookieStore,"VENDOR");
    if(input.rememberDevice){
        writeDeviceCookie(cookieStore,await issueDeviceSession(user,external?"VENDOR":"STAFF",userAgent));
    }else{
        cookieStore.set(external ? "vendor_auth_token" : "auth_token", (external ? createVendorAuthToken : createAuthToken)(user.id), {
            httpOnly: true,sameSite: "lax",secure: isAuthCookieSecure(),path: "/",maxAge: authSessionMaxAge(false),
        });
    }


    await authRepo.updateLastLogin(user.id);

    return {
        id: user.id,
        email: user.email,
        name: user.name,
        roles: user.vendorTechnicalAccount ? [...(access.technical ? ["EXTERNAL_VENDOR_TECHNICIAN"] : []), ...(access.reconciliation ? ["EXTERNAL_VENDOR_RECONCILIATION"] : [])] : user.roles.map(r => r.name),
        homePath: user.vendorTechnicalAccount ? vendorPortalHome(access) : "/admin/dashboard",
    };
}


export async function loginService(rawInput: unknown,userAgent?:string) {
    return authenticate(rawInput, process.env.APP_SURFACE === "vendor",userAgent);
}

/** Separate public authentication boundary: never issues a staff session. */
export async function vendorLoginService(rawInput: unknown,userAgent?:string) {
    return authenticate(rawInput, true,userAgent);
}
