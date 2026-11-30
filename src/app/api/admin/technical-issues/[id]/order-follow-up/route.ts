import { after, NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import {
  getServiceFollowUp,
  executeServiceFollowUp,
  ServiceFollowUpError,
  type FollowUpCommand,
} from "@/domains/order/server/service-follow-up/service-follow-up.service";
export const dynamic = "force-dynamic";
async function access() {
  const u = await getCurrentUser();
  const has = (p: string) =>
    Boolean(u?.roles?.includes("ADMIN") || u?.permissions.includes(p));
  return {
    u,
    read: has("SERVICE_VIEW") && has("ORDER_VIEW"),
    link: has("SERVICE_UPDATE") && has("ORDER_UPDATE"),
    charge: has("SERVICE_UPDATE") && has("ORDER_UPDATE"),
    create: has("ORDER_CREATE"),
  };
}
function failure(e: unknown) {
  return NextResponse.json(
    {
      error:
        e instanceof ServiceFollowUpError
          ? e.message
          : "Không xử lý được liên kết đơn hàng. Vui lòng thử lại.",
    },
    { status: e instanceof ServiceFollowUpError ? e.status : 500 },
  );
}
export async function GET(
  req: NextRequest,
  c: { params: Promise<{ id: string }> },
) {
  const a = await access();
  if (!a.u)
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (!a.read)
    return NextResponse.json(
      { error: "Bạn cần quyền xem dịch vụ và đơn hàng." },
      { status: 403 },
    );
  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    if (q.length > 100)
      return NextResponse.json({ error: "Từ khóa quá dài." }, { status: 400 });
    const v = await getServiceFollowUp((await c.params).id, q);
    return NextResponse.json(
      {
        ...v,
        canLink: a.link,
        canCharge: a.charge && (v.mode !== "SUPPLEMENT" || a.create),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(
  req: NextRequest,
  c: { params: Promise<{ id: string }> },
) {
  const a = await access();
  if (!a.u)
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (!a.read || !a.link)
    return NextResponse.json(
      { error: "Bạn cần quyền sửa dịch vụ và đơn hàng." },
      { status: 403 },
    );
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin)
    return NextResponse.json(
      { error: "Yêu cầu không hợp lệ." },
      { status: 403 },
    );
  try {
    const b = await req.json();
    if (
      !b ||
      typeof b.version !== "string" ||
      b.version.length !== 64 ||
      !["LINK", "CHARGE"].includes(b.action) ||
      (b.action === "LINK" &&
        (typeof b.orderItemId !== "string" || b.orderItemId.length > 100)) ||
      (b.action === "CHARGE" &&
        (b.confirmed !== true || !Number.isSafeInteger(b.price)))
    )
      return NextResponse.json(
        { error: "Thông tin xác nhận không hợp lệ." },
        { status: 400 },
      );
    const deliveries: Array<() => Promise<void>> = [];
    const result = await executeServiceFollowUp(
      (await c.params).id,
      b as FollowUpCommand,
      a.u.id,
      {
        deferConsumers: (work) => {
          deliveries.push(work);
        },
      },
      a.create,
    );
    // Match Order post: refresh its existing projections after commit, before
    // the detail page reloads. Durable deliveries retain retry ownership.
    for (const delivery of deliveries) {
      try {
        await delivery();
      } catch {
        after(delivery);
      }
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return failure(e);
  }
}
