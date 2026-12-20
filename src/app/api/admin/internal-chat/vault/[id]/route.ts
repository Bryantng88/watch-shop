import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {readPersonalVaultFile} from "@/domains/internal-chat/server/personal-vault.service";
import {chatFailure,chatHeaders,chatHttpActor} from "@/domains/internal-chat/server/chat-http";
export const runtime="nodejs";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{
 const {file,stored}=await readPersonalVaultFile(await chatHttpActor(),z.string().uuid().parse((await params).id));
 const inline=request.nextUrl.searchParams.get("inline")==="1"&&file.mimeType==="image/webp";
 return new NextResponse(new Uint8Array(stored.bytes),{headers:{...chatHeaders,"Content-Type":file.mimeType,"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Content-Disposition":`${inline?"inline":"attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`}});
}catch(error){return chatFailure(error);}}
