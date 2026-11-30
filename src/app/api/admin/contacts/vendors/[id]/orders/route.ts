import { vendorTransactionQuery } from "@/domains/contacts/shared/vendor-transactions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/getCurrentUser";
import { vendorTransactionsAccess } from "@/domains/contacts/shared/contact-access";
import { validDirectoryView } from "@/domains/contacts/shared/contact-directory";
import { getVendorTransactions } from "@/domains/contacts/server/vendor-transactions.service";
export const dynamic = "force-dynamic";
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const scope = vendorTransactionsAccess(user);
  if (!scope)
    return NextResponse.json(
      { error: "Không có quyền xem giao dịch nhà cung cấp." },
      { status: 403 },
    );
  const { id } = await context.params;
  const page = Number(request.nextUrl.searchParams.get("page") || 1),
    view = request.nextUrl.searchParams.get("view") || "all";
  if (
    !id.trim() ||
    id.length > 100 ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    !validDirectoryView("vendors", view)
  )
    return NextResponse.json(
      { error: "Bộ lọc không hợp lệ." },
      { status: 400 },
    );
  const query = vendorTransactionQuery.safeParse(
    Object.fromEntries(
      ["mode", "source", "direction", "q"].map((key) => [
        key,
        request.nextUrl.searchParams.get(key) ?? undefined,
      ]),
    ),
  );
  if (!query.success)
    return NextResponse.json(
      { error: "Bộ lọc giao dịch không hợp lệ." },
      { status: 400 },
    );
  try {
    const result = await getVendorTransactions(
      id,
      page,
      view,
      scope,
      undefined,
      query.data,
    );
    return result
      ? NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
      : NextResponse.json(
          { error: "Không tìm thấy nhà cung cấp." },
          { status: 404 },
        );
  } catch {
    return NextResponse.json(
      { error: "Không tải được giao dịch. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
