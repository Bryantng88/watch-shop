import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { recoverDurableDeliveries } from "@/domains/projection/server/projection-maintenance.service";
import { NextResponse } from "next/server";
import { runWorkPush } from "@/domains/notification/server/work-push.service";
import { recordStorefrontSamples } from "@/domains/notification/server/storefront-monitor.service";
import { storefrontSamplesSchema } from "@/domains/notification/server/storefront-monitor-state";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const expected = process.env.INTERNAL_JOB_SECRET;
  const supplied = req.headers.get("x-internal-job-secret");
  if (!expected || !supplied || Buffer.byteLength(expected) !== Buffer.byteLength(supplied) || !timingSafeEqual(Buffer.from(expected),Buffer.from(supplied))) return NextResponse.json({error:"Unauthorized"},{status:401});
  try {
    let monitorAccepted = true;
    let fastOnly = false;
    const text = await req.text();
    if (Buffer.byteLength(text) > 4_096) return NextResponse.json({error:"Payload too large"},{status:413});
    if (text) {
      let body;
      try { body = JSON.parse(text); } catch { return NextResponse.json({error:"Invalid observation"},{status:400}); }
      if (!body || typeof body !== "object" || Array.isArray(body) || (body.fastOnly !== undefined && typeof body.fastOnly !== "boolean")) return NextResponse.json({error:"Invalid observation"},{status:400});
      fastOnly = body.fastOnly === true;
      if (body.monitorSamples !== undefined) {
        const parsed = storefrontSamplesSchema.safeParse(body.monitorSamples);
        if (!parsed.success) return NextResponse.json({error:"Invalid observation"},{status:400});
        try { await recordStorefrontSamples(parsed.data); }
        catch { monitorAccepted = false; }
      }
    }
    if (!fastOnly) after(async () => {
      try {await recoverDurableDeliveries();}
      catch {console.error("[durable-delivery] recovery cycle failed");}
    });
    // A monitor persistence failure must not skip the existing reminder cycle.
    return NextResponse.json({...await runWorkPush(new Date(), undefined, {reminders:!fastOnly}),monitorAccepted},{headers:{"Cache-Control":"no-store"}});
  }
  catch { return NextResponse.json({error:"Notification cycle failed"},{status:500}); }
}
