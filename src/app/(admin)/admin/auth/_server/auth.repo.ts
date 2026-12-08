// app/(admin)/admin/auth/_server/auth.repo.ts
import { prisma } from "@/server/db/client";

export async function findUserByEmail(email: string) {
    return prisma.user.findUnique({
        where: { email },
        include: {
            vendorTechnicalAccount: { select: { userId: true, vendorId: true, isActive: true, vendor: { select: { isActive: true } } } },
            roles: {
                include: {
                    permissions: true,
                },
            },
        },
    });
}

/** Username excludes @, so the legacy email fallback is unambiguous. */
export async function findUserByLogin(identifier: string) {
    const normalized = identifier.trim().toLowerCase();
    return prisma.user.findFirst({
        where: normalized.includes("@") ? { email: { equals: normalized, mode: "insensitive" } } : { username: normalized },
        include: { vendorTechnicalAccount: { select: { userId: true, vendorId: true, isActive: true, vendor: { select: { isActive: true } } } }, roles: { include: { permissions: true } } },
    });
}

export async function updateLastLogin(userId: string) {
    return prisma.user.update({
        where: { id: userId },
        data: {
            updatedAt: new Date(),
        },
    });
}
export async function findUserById(id: string) {
    return prisma.user.findUnique({
        where: { id },
        include: {
            vendorTechnicalAccount: { select: { userId: true, vendorId: true, isActive: true, vendor: { select: { isActive: true } } } },
            roles: {
                include: {
                    permissions: true,
                },
            },
        },
    });
}

export async function getUserList() {
    return prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        include: {
            roles: {
                include: {
                    permissions: true,
                },
            },
        },
    });
}

