import { redirect } from "next/navigation";

export default function LegacyPurchaseRequestsPage() {
  redirect("/admin/personal-work?view=list");
}
