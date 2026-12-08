import VendorTechnicalAccountPanel from "@/domains/service/ui/vendor-portal/VendorTechnicalAccountPanel";
import { prisma } from "@/server/db/client";
import { assertInternalTechnicalActor } from "@/domains/service/server/vendor-portal/vendor-technical.service";
// app/(admin)/admin/users/page.tsx
import { requireAnyPermission } from "@/server/auth/requirePermission";
import { PERMISSIONS } from "@/constants/permissions";
import { getAdminUserList, getAllRoles } from "./_server/user.service";
import UserListPageClient from "./_client/ListUser";

import DirectoryWorkspace from "@/domains/contacts/client/DirectoryWorkspace";
import { directoryEntries } from "@/domains/contacts/shared/directory-navigation";

export default async function UsersPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const resolvedSearchParams = await searchParams;
    const user = await requireAnyPermission([PERMISSIONS.USER_VIEW, PERMISSIONS.USER_MANAGE]);
    const permissionSet = new Set(user.permissions);
    const isAdmin = user.roles.includes("ADMIN");

    const [{ items, total, page, pageSize }, roles] = await Promise.all([
        getAdminUserList(resolvedSearchParams),
        getAllRoles(),
    ]);

    const vendorId=typeof resolvedSearchParams.vendorId === "string" ? resolvedSearchParams.vendorId : null;
    let accountVendor: {id:string;name:string}|null=null;
    if(vendorId && (isAdmin || permissionSet.has(PERMISSIONS.USER_MANAGE) && permissionSet.has(PERMISSIONS.SERVICE_UPDATE))) {
        await assertInternalTechnicalActor(user.id,true);
        accountVendor=await prisma.vendor.findUnique({where:{id:vendorId},select:{id:true,name:true}});
    }
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return (
        <DirectoryWorkspace entries={directoryEntries(user)} selected="/admin/users">{accountVendor && <VendorTechnicalAccountPanel vendorId={accountVendor.id} vendorName={accountVendor.name}/>}<UserListPageClient
            items={items}
            total={total}
            page={page}
            pageSize={pageSize}
            totalPages={totalPages}
            rawSearchParams={resolvedSearchParams}
            roles={roles}
            canCreate={isAdmin || permissionSet.has(PERMISSIONS.USER_CREATE) || permissionSet.has(PERMISSIONS.USER_MANAGE)}
            canUpdate={isAdmin || permissionSet.has(PERMISSIONS.USER_UPDATE) || permissionSet.has(PERMISSIONS.USER_MANAGE)}
            canManageRoles={isAdmin || permissionSet.has(PERMISSIONS.USER_MANAGE)}
        /></DirectoryWorkspace>
    );


}

