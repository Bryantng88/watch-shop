import { GetObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { prisma } from "@/server/db/client";
import { s3, S3_BUCKET } from "@/server/s3";
import { requireVendorPortalAccount, vendorIssueScope, VendorPortalError } from "./vendor-portal-access";

let activeImages=0;
const imageWaiters:Array<()=>void>=[];
async function acquireImageSlot() {
  if(activeImages>=2) {if(imageWaiters.length>=8)throw new VendorPortalError("Đang tải nhiều ảnh. Vui lòng thử lại.",429);await new Promise<void>(resolve=>imageWaiters.push(resolve));}
  else activeImages++;
  return ()=>{const next=imageWaiters.shift();if(next)next();else activeImages--;};
}

/** No caller-selected key, URL or product ID crosses this boundary. */
export async function getVendorWatchImage(userId: string, issueId: string) {
  const account = await requireVendorPortalAccount(prisma,userId);
  const where = {id:issueId,...vendorIssueScope(account.vendorId)};
  const issue = await prisma.technicalIssue.findFirst({where,select:{
    serviceRequest:{select:{product:{select:{
      primaryImageUrl:true,storefrontImageKey:true,
      productImage:{take:1,orderBy:[{isPrimary:"desc"},{sortOrder:"asc"}],select:{fileKey:true}}
    }}}}
  }});

  const product = issue?.serviceRequest.product;
  if (!product) throw new VendorPortalError("Không tìm thấy ảnh của phiếu được giao.",404);
  let key = product.productImage[0]?.fileKey || product.primaryImageUrl || product.storefrontImageKey || "";
  if (key.startsWith("/api/media/sign?")) key = new URL(key,"https://local.invalid").searchParams.get("key") || "";
  if (/^https?:/.test(key)) {
    const url=new URL(key); const allowed=[process.env.S3_ENDPOINT,process.env.CDN_DOMAIN].filter(Boolean).map(value=>new URL(value!.includes("://")?value!:"https://"+value).host);
    if(!allowed.includes(url.host)) throw new VendorPortalError("Chưa có ảnh phù hợp.",404);
    key=decodeURIComponent(url.pathname).replace(/^\/+/,'');
    if(key.startsWith(S3_BUCKET+"/")) key=key.slice(S3_BUCKET.length+1);
  }
  key=key.replace(/^\/+/,'');
  if (!key || key.split("/").includes("..")) throw new VendorPortalError("Chưa có ảnh watch.",404);
  const release=await acquireImageSlot();
  try {
  const file = await s3.send(new GetObjectCommand({Bucket:S3_BUCKET,Key:key}),{abortSignal:AbortSignal.timeout(10000)});
  if(!file.Body || (file.ContentLength || 0)>12*1024*1024) throw new VendorPortalError("Ảnh chưa thể hiển thị.",404);
  const chunks:Uint8Array[]=[];let bytes=0;
  for await(const chunk of file.Body as AsyncIterable<Uint8Array>) {bytes+=chunk.length;if(bytes>12*1024*1024)throw new VendorPortalError("Ảnh quá lớn.",413);chunks.push(chunk);}
  const source=Buffer.concat(chunks);const image=sharp(source,{limitInputPixels:20000000});
  const metadata=await image.metadata();if(!["jpeg","png","webp","heif","avif","gif"].includes(metadata.format||""))throw new VendorPortalError("Định dạng ảnh chưa hỗ trợ.",404);
  const result=await image.rotate().resize(480,480,{fit:"inside",withoutEnlargement:true}).webp({quality:78}).toBuffer();
  await requireVendorPortalAccount(prisma,userId);
  if(!await prisma.technicalIssue.count({where}))throw new VendorPortalError("Phiếu đã đổi người xử lý.",404);
  return result;
  } finally {release();}
}
