import { refreshDeviceSession } from "@/server/auth/session-refresh";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return refreshDeviceSession(request, "VENDOR");
}
