import { vendorPortalHome } from "@/domains/vendor/shared/vendor-portal-capabilities";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { z } from "zod";
import { prisma, type DB } from "@/server/db/client";
import { optionalAccountEmail } from "@/domains/user/shared/login-identity";
import { vendorPasswordInput, type VendorProfile } from "../../shared/vendor-account";
import { requireVendorIdentity, VendorPortalError } from "./vendor-portal-access";

const input = z.object({
  userVersion: z.iso.datetime(), vendorVersion: z.iso.datetime(),
  email: optionalAccountEmail, phone: z.string().trim().max(30).regex(/^[+0-9(). \-]*$/),
  bankName: z.string().trim().max(150), bankAcc: z.string().trim().max(80).regex(/^[a-zA-Z0-9 \-]*$/),
  avatar: z.string().max(350000).nullable().optional(),
}).strict();
const passwordInput = z.object({currentPassword:z.string().min(1).max(256),password:vendorPasswordInput}).strict();

async function readProfile(db: DB, userId: string): Promise<VendorProfile> {
  const account = await requireVendorIdentity(db,userId);
  const user = await db.user.findUniqueOrThrow({where:{id:userId},select:{username:true,name:true,email:true,avatarUrl:true,updatedAt:true}});
  const vendor = await db.vendor.findUniqueOrThrow({where:{id:account.vendorId},select:{email:true,phone:true,bankName:true,bankAcc:true,updatedAt:true}});
  const banks = await db.bank.findMany({select:{bankName:true},orderBy:{bankName:"asc"}});
  return {portalHome: vendorPortalHome(account.access),username:user.username,name:user.name||account.vendor.name,email:user.email||vendor.email||"",avatarUrl:user.avatarUrl,phone:vendor.phone||"",bankName:vendor.bankName||"",bankAcc:vendor.bankAcc||"",userVersion:user.updatedAt.toISOString(),vendorVersion:vendor.updatedAt.toISOString(),banks:banks.map(bank=>bank.bankName)};
}
export async function getVendorProfile(userId:string){return readProfile(prisma,userId);}

async function lockProfile(db:DB,userId:string){
  const identity=await db.vendorTechnicalAccount.findUnique({where:{userId},select:{vendorId:true}});
  if(!identity)throw new VendorPortalError("Không có quyền truy cập.",403);
  await db.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${identity.vendorId} FOR UPDATE`;
  await db.$queryRaw`SELECT "userId" FROM "VendorTechnicalAccount" WHERE "userId" = ${userId} FOR UPDATE`;
  await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  return requireVendorIdentity(db,userId);
}
async function avatarImage(raw:string|null|undefined){
  if(raw===undefined||raw===null)return raw;
  if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw))throw new VendorPortalError("Chọn ảnh JPG, PNG hoặc WebP hợp lệ.");
  try{
    const bytes=Buffer.from(raw.split(",")[1],"base64");
    if(bytes.length>250000)throw new Error();
    const image=sharp(bytes,{limitInputPixels:10000000,animated:false});
    const meta=await image.metadata();if(!["jpeg","png","webp"].includes(meta.format||""))throw new Error();
    const result=await image.rotate().resize(128,128,{fit:"cover"}).webp({quality:80}).toBuffer();
    if(result.length>48000)throw new Error();
    return "data:image/webp;base64,"+result.toString("base64");
  }catch{throw new VendorPortalError("Ảnh chưa hợp lệ hoặc quá lớn. Chọn ảnh khác.");}
}
export async function updateVendorProfile(userId:string,raw:unknown){
  const parsed=input.safeParse(raw);if(!parsed.success)throw new VendorPortalError("Thông tin hồ sơ chưa hợp lệ.");
  await requireVendorIdentity(prisma,userId);
  const data=parsed.data,avatar=await avatarImage(data.avatar);
  try{return await prisma.$transaction(async tx=>{
    const account=await lockProfile(tx,userId),current=await readProfile(tx,userId);
    if(current.userVersion!==data.userVersion||current.vendorVersion!==data.vendorVersion)throw new VendorPortalError("Hồ sơ đã thay đổi. Tải lại trước khi sửa tiếp.",409);
    if(data.bankName&&!await tx.bank.findUnique({where:{bankName:data.bankName},select:{id:true}}))throw new VendorPortalError("Chọn ngân hàng trong danh sách.");
    if(data.bankAcc&&!data.bankName)throw new VendorPortalError("Chọn ngân hàng cho số tài khoản.");
    const email=data.email||null;
    await tx.user.update({where:{id:userId},data:{email,...(avatar!==undefined?{avatarUrl:avatar}:{})}});
    await tx.vendor.update({where:{id:account.vendorId},data:{email,phone:data.phone||null,bankName:data.bankName||null,bankAcc:data.bankAcc||null}});
    return readProfile(tx,userId);
  });}catch(error){if(error&&typeof error==="object"&&"code" in error&&error.code==="P2002")throw new VendorPortalError("Email đã được sử dụng.",409);throw error;}
}
export async function changeVendorPassword(userId:string,raw:unknown){
  const parsed=passwordInput.safeParse(raw);if(!parsed.success)throw new VendorPortalError("Nhập mật khẩu hiện tại và mật khẩu mới từ 6 ký tự (tối đa 72 byte).");
  await requireVendorIdentity(prisma,userId);
  const hash=await bcrypt.hash(parsed.data.password,10);
  await prisma.$transaction(async tx=>{
    await lockProfile(tx,userId);
    const user=await tx.user.findUniqueOrThrow({where:{id:userId},select:{passwordHash:true}});
    if(!user.passwordHash||!await bcrypt.compare(parsed.data.currentPassword,user.passwordHash))throw new VendorPortalError("Mật khẩu hiện tại không đúng.");
    await tx.user.update({where:{id:userId},data:{passwordHash:hash}});
  });
}
