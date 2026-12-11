import { redirect } from "next/navigation";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import { getVendorProfile } from "@/domains/service/server/vendor-portal/vendor-profile.service";
import VendorProfileWorkspace from "@/domains/service/ui/vendor-portal/VendorProfileWorkspace";
export const dynamic="force-dynamic";
export const metadata={title:"Hồ sơ tài khoản NCC"};
export default async function VendorProfilePage(){const user=await getVendorCurrentUser();if(!user)redirect("/vendor/login");return <VendorProfileWorkspace initial={await getVendorProfile(user.id)}/>;}
