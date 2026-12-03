"use client";
import Link from "next/link";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
export default function BenWatchLookupError({ reset }: { reset: () => void }) {
  return <div className="mx-auto max-w-3xl space-y-4 p-5"><Link href="/admin/ben">← Ben</Link><p role="alert">Chưa tải được danh sách đồng hồ.</p><AdminButton variant="secondary" onClick={reset}>Thử lại</AdminButton></div>;
}
