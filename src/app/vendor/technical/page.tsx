import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import { redirect } from "next/navigation";
import { getVendorTechnicalPage } from "@/domains/service/server/vendor-portal/vendor-technical.query";
import VendorTechnicalWorkspace from "@/domains/service/ui/vendor-portal/VendorTechnicalWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Phiáº¿u ká»¹ thuáº­t Ä‘Æ°á»£c giao" };
export default async function VendorTechnicalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getVendorCurrentUser();
  if (!user) redirect("/vendor/login");
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
  return <VendorTechnicalWorkspace data={await getVendorTechnicalPage(user.id, params)} />;
}
