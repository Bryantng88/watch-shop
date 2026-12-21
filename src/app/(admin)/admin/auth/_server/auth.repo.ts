// app/(admin)/admin/auth/_server/auth.repo.ts
import { prisma } from "@/server/db/client";

export async function findUserByEmail(email: string) {
    return prisma.user.findUnique({
        where: { email },
        include: {
            vendorTechnicalAccount: { select: { userId: true, vendorId: true, isActive: true, reconciliationEnabled: true, vendor: { select: { isActive: true, role: true, businessRoles: true } } } },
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
    const include={vendorTechnicalAccount:{select:{userId:true,vendorId:true,isActive:true,reconciliationEnabled:true,vendor:{select:{isActive:true,role:true,businessRoles:true}}}},roles:{include:{permissions:true}}} as const;
    if(normalized.includes("@")){
        const matches=await prisma.user.findMany({where:{email:{equals:normalized,mode:"insensitive"}},include,take:2});
        // Ambiguous historical casing must never choose a different user's account.
        return matches.length===1?matches[0]:null;
    }
    return prisma.user.findUnique({where:{username:normalized},include});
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
        // This projection enters unstable_cache: keep it JSON-safe and exclude storage quotas/passwords.
        select: {
            id: true,
            email: true,
            username: true,
            name: true,
            avatarUrl: true,
            isActive: true,
            vendorTechnicalAccount: { select: { userId: true, vendorId: true, isActive: true, reconciliationEnabled: true, vendor: { select: { isActive: true, role: true, businessRoles: true } } } },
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

