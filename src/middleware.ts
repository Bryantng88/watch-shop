import { vendorSurfaceRoute } from "@/server/auth/vendor-surface";
import { vendorPortalCapabilities, vendorPortalHome } from "@/domains/vendor/shared/vendor-portal-capabilities";
import { externalVendorRoute } from "@/domains/service/shared/vendor-technical";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {resolveAuthSession,writeDeviceCookie,SESSION_HEADERS} from "@/server/auth/device-session";
import { getAdminApiPolicy, getAdminPagePolicy, isAdminAccessAllowed } from "@/server/auth/admin-api-policy";
import { findUserById } from "@/app/(admin)/admin/auth/_server/auth.repo";

export async function middleware(req: NextRequest) {
    const vendorSurface = process.env.APP_SURFACE === "vendor";
    if (vendorSurface) {
        const route = vendorSurfaceRoute(req.nextUrl.pathname, req.method);
        if (route === "DENY") return new NextResponse(null, { status: 404 });
        if (route === "HOME") return NextResponse.redirect(new URL("/vendor/technical", req.url));
        if (route === "PUBLIC") return NextResponse.next();
    } else {
        // Public vendor login is also usable on the private staging host.
        if (req.nextUrl.pathname === "/vendor/login" || /^\/api\/vendor\/auth\/(login|logout|session)$/.test(req.nextUrl.pathname)) return NextResponse.next();
        if (!["/admin", "/api/admin", "/api/media", "/vendor", "/api/vendor"].some(prefix => req.nextUrl.pathname === prefix || req.nextUrl.pathname.startsWith(prefix + "/"))) return NextResponse.next();
    }
    const vendorSession = await resolveAuthSession(req.cookies,"VENDOR",{touch:true});
    const session = vendorSession ?? (vendorSurface ? null : await resolveAuthSession(req.cookies,"STAFF",{touch:true}));
    const authenticatedNext=()=>{
        const response=NextResponse.next();
        for(const [key,value]of Object.entries(SESSION_HEADERS))response.headers.set(key,value);
        if(session?.renewal)writeDeviceCookie(response.cookies,session.renewal);
        return response;
    };
    const protectedApi =
        req.nextUrl.pathname.startsWith("/api/vendor") ||
        req.nextUrl.pathname.startsWith("/api/admin") ||
        req.nextUrl.pathname.startsWith("/api/media");

    if (session) {
        const user = await findUserById(session.userId);
        if (!user?.isActive) {
            return protectedApi
                ? NextResponse.json({ message: "Unauthorized" }, { status: 401 })
                : NextResponse.redirect(new URL(req.nextUrl.pathname.startsWith("/vendor/") || vendorSurface ? "/vendor/login" : "/login", req.url));
        }

        if (vendorSession && !user.vendorTechnicalAccount) {
            return protectedApi ? NextResponse.json({ message: "Forbidden" }, { status: 403 }) : NextResponse.redirect(new URL("/403", req.url));
        }
        if (user.vendorTechnicalAccount) {
            const account = user.vendorTechnicalAccount;
            const access = vendorPortalCapabilities(account, user.roles, user.isActive);
            const path = req.nextUrl.pathname;
            const financial = path === "/vendor/reconciliation" || path === "/api/vendor/reconciliation" || path.startsWith("/api/vendor/reconciliation/");
            const profile = path === "/vendor/profile" || path.startsWith("/api/vendor/profile");
            const permitted = financial ? access.reconciliation : profile ? access.technical || access.reconciliation : access.technical;
            const decision = externalVendorRoute(path, req.method);
            if ((access.technical || access.reconciliation) && (decision === "HOME" || (path === "/vendor/technical" && !access.technical))) return NextResponse.redirect(new URL(vendorPortalHome(access), req.url));
            if (permitted && decision === "PORTAL") return authenticatedNext();
            return protectedApi ? NextResponse.json({ message: "Forbidden" }, { status: 403 }) : NextResponse.redirect(new URL("/403", req.url));
        }
        if (req.nextUrl.pathname.startsWith("/vendor/") || req.nextUrl.pathname.startsWith("/api/vendor/")) {
            return protectedApi ? NextResponse.json({ message: "Forbidden" }, { status: 403 }) : NextResponse.redirect(new URL("/403", req.url));
        }

        const policy = protectedApi
            ? getAdminApiPolicy(req.nextUrl.pathname, req.method)
            : getAdminPagePolicy(req.nextUrl.pathname);
        const roles = user.roles.map((role) => role.name);
        const permissions = new Set(
            user.roles.flatMap((role) => role.permissions.map((permission) => permission.code))
        );
        const allowed =
            roles.includes("ADMIN") || isAdminAccessAllowed(policy, permissions);

        if (allowed) return authenticatedNext();

        console.warn("[admin api denied]", {
            pathname: req.nextUrl.pathname,
            method: req.method,
            userId: user.id,
            policy,
        });
        return protectedApi
            ? NextResponse.json({ message: "Forbidden" }, { status: 403 })
            : NextResponse.redirect(new URL("/403", req.url));
    }

    if (protectedApi) {
        return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const loginUrl = new URL(req.nextUrl.pathname.startsWith("/vendor/") || vendorSurface ? "/vendor/login" : "/login", req.url);
    loginUrl.searchParams.set(
        "next",
        `${req.nextUrl.pathname}${req.nextUrl.search}`
    );
    return NextResponse.redirect(loginUrl);
}

export const config = {
    matcher: ["/:path*"],
};

export const runtime = "nodejs";
