import { NextResponse } from "next/server";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import {
  getVendorTechnicalAccount,
  createVendorTechnicalAccount,
  updateVendorTechnicalAccount,
  assertReconciliationManager,
} from "@/domains/service/server/vendor-portal/vendor-account.service";
import { assertInternalTechnicalActor } from "@/domains/service/server/vendor-portal/vendor-technical.service";
import {
  assertVendorMutationOrigin,
  vendorPortalResponseError,
} from "@/domains/service/server/vendor-portal/vendor-portal-http";

async function accountPayload(
  actorId: string,
  account: Awaited<ReturnType<typeof getVendorTechnicalAccount>>,
) {
  let canManageReconciliation = false;
  try {
    await assertReconciliationManager(actorId);
    canManageReconciliation = true;
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !("status" in error) ||
      error.status !== 403
    )
      throw error;
  }
  return {
    canManageReconciliation,
    account:
      account && !canManageReconciliation
        ? {
            ...account,
            vendor: {
              reconciliationCustomerId: null,
              reconciliationCustomer: null,
            },
          }
        : account,
  };
}

async function actor() {
  const user = await requirePermissionApi("USER_MANAGE");
  if (user instanceof Response) return user;
  if (
    !user.roles.includes("ADMIN") &&
    !user.permissions.includes("SERVICE_UPDATE")
  )
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  await assertInternalTechnicalActor(user.id);
  return user;
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await actor();
    if (user instanceof Response) return user;
    return NextResponse.json(
      await accountPayload(
        user.id,
        await getVendorTechnicalAccount((await params).id),
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return vendorPortalResponseError(error);
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    assertVendorMutationOrigin(request);
    const user = await actor();
    if (user instanceof Response) return user;
    return NextResponse.json(
      await accountPayload(
        user.id,
        await createVendorTechnicalAccount(
          user.id,
          (await params).id,
          await request.json(),
        ),
      ),
      { status: 201 },
    );
  } catch (error) {
    return vendorPortalResponseError(error);
  }
}
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    assertVendorMutationOrigin(request);
    const user = await actor();
    if (user instanceof Response) return user;
    return NextResponse.json(
      await accountPayload(
        user.id,
        await updateVendorTechnicalAccount(
          user.id,
          (await params).id,
          await request.json(),
        ),
      ),
    );
  } catch (error) {
    return vendorPortalResponseError(error);
  }
}
