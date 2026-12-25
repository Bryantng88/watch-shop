import {userAvatarChange} from "@/domains/user/server/user-avatar.service";
import { userListStatus } from "@/domains/user/shared/user-list-filter";
import { usernameInput, optionalAccountEmail, accountEmailInput } from "@/domains/user/shared/login-identity";
import { vendorPasswordInput } from "@/domains/service/shared/vendor-account";
// src/app/(admin)/admin/users/_server/user.service.ts
import * as userRepo from "./user.repo";
import bcrypt from "bcryptjs";
import { prisma } from "@/server/db/client";
import {userCollaborationChanges} from "@/domains/internal-chat/server/user-collaboration-policy";
import type {ChatActor} from "@/domains/internal-chat/server/chat-access";

export type PermissionDTO = {
    id: string;
    code: string;
    description: string | null;
};

export type RoleDTO = {
    id: string;
    name: string;
    description: string | null;
    permissions: string[];
};

export type RoleManageDTO = {
    id: string;
    name: string;
    description: string | null;
    permissions: PermissionDTO[];
};

const DEFAULT_PAGE_SIZE = 20;

export async function getAdminUserList(raw: Record<string, unknown>) {
    const page = Math.max(1, Number(raw.page ?? 1)) || 1;
    const pageSize = Math.max(1, Number(raw.pageSize ?? DEFAULT_PAGE_SIZE)) || DEFAULT_PAGE_SIZE;
    const skip = (page - 1) * pageSize;
    const take = pageSize;

    const q = String(raw.q ?? "").trim();
    const { items, total } = await userRepo.getUserListRepo({ skip, take, q, status: userListStatus(raw.status) });

    const rows = items.map((u) => ({
        id: u.id,
        email: u.email || "",
        username: u.username,
        name: u.name,
        avatarUrl:u.avatarUrl,
        isActive: u.isActive,
        collaboration:{manageGroups:u.chatGroupManage,quotaMb:Number(u.personalStorageQuotaBytes)/1048576},
        isVendorAccount: !!u.vendorTechnicalAccount,
        roles: u.roles.map((r) => ({ id: r.id, name: r.name })),
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
    }));

    return {
        items: rows,
        total,
        page,
        pageSize,
    };
}

export async function createAdminUser(input: {
    email?: string;
    username?: string;
    name?: string;
    password: string;
    roleId?: string;
    roleIds?: string[];
    isActive?: boolean;
    collaboration?:unknown;
},actor:ChatActor) {
    const collaboration=await userCollaborationChanges(input.collaboration,actor);
    const username = input.username ? usernameInput.parse(input.username) : undefined;
    const email = accountEmailInput.parse(input.email);
    if ((!username && !email) || !input.password) throw new Error("INVALID_INPUT");
    if (username && await prisma.user.findUnique({where:{username},select:{id:true}})) throw new Error("USERNAME_EXISTS");

    if (input.password.length < 8) {
        throw new Error("Mật khẩu tối thiểu 8 ký tự");
    }

    const existed = email ? await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
    }) : null;

    if (existed) {
        throw new Error("Email đã tồn tại");
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const roleIds = Array.from(new Set(input.roleIds ?? (input.roleId ? [input.roleId] : [])));
    if (!roleIds.length) throw new Error("INVALID_INPUT");

    return userRepo.createUserRepo({
        ...collaboration,
        email,
        username,
        name: input.name?.trim() || username || email || undefined,
        passwordHash,
        roleIds,
        isActive: input.isActive !== false,
    });
}

export async function updateUserService(
    userId: string,
    input: {
        email?: string;
        username?: string;
        name?: string;
        avatarUrl?:string|null;
        isActive?: boolean;
        password?: string;
        roleIds?: string[];
        collaboration?:unknown;
    },
    actor:ChatActor
) {
    const avatar=input.avatarUrl!==undefined?await userAvatarChange(userId,input.avatarUrl,actor):{};
    const collaboration=await userCollaborationChanges(input.collaboration,actor);
    let email: string | undefined;
    if(input.email!==undefined){
        const current=await prisma.user.findUniqueOrThrow({where:{id:userId},select:{email:true}});
        const supplied=optionalAccountEmail.parse(input.email)||null;
        // Legacy addresses are retained only when unchanged; editing quota/roles cannot lock out an old user.
        email=supplied===current.email?undefined:accountEmailInput.parse(input.email);
    }
    const username = input.username ? usernameInput.parse(input.username) : undefined;
    if (username && await prisma.user.findFirst({where:{username,id:{not:userId}},select:{id:true}})) throw new Error("USERNAME_EXISTS");
    if (email !== undefined || username !== undefined) {
        const current=await prisma.user.findUniqueOrThrow({where:{id:userId},select:{email:true,username:true}});
        if (!(username || current.username) && !(email === undefined ? current.email : email)) throw new Error("INVALID_INPUT");
    }
    if (email) {
        const duplicate = await prisma.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" }, id: { not: userId } },
            select: { id: true },
        });
        if (duplicate) throw new Error("EMAIL_EXISTS");
    }
    if (input.password) {
        const vendorAccount = await prisma.vendorTechnicalAccount.findUnique({ where: { userId }, select: { userId: true } });
        if (vendorAccount ? !vendorPasswordInput.safeParse(input.password).success : input.password.length < 8) throw new Error("PASSWORD_TOO_SHORT");
    }
    if (Array.isArray(input.roleIds) && input.roleIds.length === 0) throw new Error("ROLE_REQUIRED");

    return userRepo.updateUserRepo(prisma, userId, {
        ...collaboration,
        ...avatar,
        ...(email !== undefined ? { email } : {}),
        ...(username ? { username } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() || username || "" } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.password ? { passwordHash: await bcrypt.hash(input.password, 10) } : {}),
        ...(Array.isArray(input.roleIds) ? { roleIds: Array.from(new Set(input.roleIds)) } : {}),
    });
}

export async function getAllRoles(): Promise<RoleDTO[]> {
    const roles = await userRepo.getAllRolesRepo();

    return roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions.map((p) => p.code),
    }));
}

export async function getRoleManagementData(): Promise<{
    roles: RoleManageDTO[];
    permissions: PermissionDTO[];
}> {
    const [roles, permissions] = await Promise.all([
        userRepo.getAllRolesRepo(),
        userRepo.getAllPermissionsRepo(),
    ]);

    return {
        roles: roles.map((r) => ({
            id: r.id,
            name: r.name,
            description: r.description,
            permissions: r.permissions.map((p) => ({
                id: p.id,
                code: p.code,
                description: p.description,
            })),
        })),
        permissions,
    };
}

function normalizeRoleName(name: string) {
    return String(name ?? "")
        .trim()
        .replace(/\s+/g, "_")
        .toUpperCase();
}

function normalizePermissionCode(code: string) {
    return String(code ?? "")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .replace(/_+/g, "_")
        .toUpperCase();
}

async function assertPermissionIdsExist(permissionIds: string[]) {
    const ids = Array.from(new Set(permissionIds.filter(Boolean)));
    if (!ids.length) return ids;

    const count = await prisma.permission.count({
        where: { id: { in: ids } },
    });

    if (count !== ids.length) {
        throw new Error("Một số permission không tồn tại");
    }

    return ids;
}

export async function createRoleService(input: {
    name: string;
    description?: string | null;
    permissionIds?: string[];
}) {
    const name = normalizeRoleName(input.name);
    if (!name) throw new Error("Thiếu tên role");

    const existed = await prisma.role.findUnique({
        where: { name },
        select: { id: true },
    });

    if (existed) {
        throw new Error("Role đã tồn tại");
    }

    const permissionIds = await assertPermissionIdsExist(input.permissionIds ?? []);

    return prisma.role.create({
        data: {
            name,
            description: input.description?.trim() || null,
            permissions: {
                connect: permissionIds.map((id) => ({ id })),
            },
        },
        select: {
            id: true,
            name: true,
            description: true,
            permissions: {
                select: {
                    id: true,
                    code: true,
                    description: true,
                },
                orderBy: { code: "asc" },
            },
        },
    });
}

export async function updateRoleService(
    roleId: string,
    input: {
        name?: string;
        description?: string | null;
        permissionIds?: string[];
    }
) {
    const current = await prisma.role.findUnique({
        where: { id: roleId },
        select: { id: true, name: true },
    });

    if (!current) {
        throw new Error("Không tìm thấy role");
    }

    const nextName = input.name ? normalizeRoleName(input.name) : current.name;

    if (nextName !== current.name) {
        const dup = await prisma.role.findFirst({
            where: {
                name: nextName,
                id: { not: roleId },
            },
            select: { id: true },
        });

        if (dup) {
            throw new Error("Tên role đã tồn tại");
        }
    }

    const shouldUpdatePermissions = Array.isArray(input.permissionIds);
    const permissionIds = shouldUpdatePermissions
        ? await assertPermissionIdsExist(input.permissionIds ?? [])
        : [];

    return prisma.role.update({
        where: { id: roleId },
        data: {
            name: nextName,
            description: input.description?.trim() || null,
            ...(shouldUpdatePermissions
                ? {
                    permissions: {
                        set: permissionIds.map((id) => ({ id })),
                    },
                }
                : {}),
        },
        select: {
            id: true,
            name: true,
            description: true,
            permissions: {
                select: {
                    id: true,
                    code: true,
                    description: true,
                },
                orderBy: { code: "asc" },
            },
        },
    });
}

export async function createPermissionService(input: {
    code: string;
    description?: string | null;
}) {
    const code = normalizePermissionCode(input.code);

    if (!code) {
        throw new Error("Thiếu mã permission");
    }

    if (code.length < 3) {
        throw new Error("Mã permission quá ngắn");
    }

    const existed = await userRepo.findPermissionByCodeRepo(code);
    if (existed) {
        throw new Error("Permission đã tồn tại");
    }

    return userRepo.createPermissionRepo({
        code,
        description: input.description?.trim() || null,
    });
}

export async function updatePermissionService(
    permissionId: string,
    input: {
        code?: string;
        description?: string | null;
    }
) {
    const current = await userRepo.findPermissionByIdRepo(permissionId);
    if (!current) {
        throw new Error("Không tìm thấy permission");
    }

    const nextCode = input.code === undefined
        ? current.code
        : normalizePermissionCode(input.code);

    if (!nextCode) {
        throw new Error("Thiếu mã permission");
    }

    if (nextCode !== current.code) {
        const dup = await userRepo.findPermissionByCodeRepo(nextCode);
        if (dup && dup.id !== permissionId) {
            throw new Error("Permission đã tồn tại");
        }
    }

    return userRepo.updatePermissionRepo(permissionId, {
        code: nextCode,
        description: input.description,
    });
}

