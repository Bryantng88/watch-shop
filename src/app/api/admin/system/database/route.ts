import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/server/auth/getCurrentUser';
import { databaseRecoveryRequest } from '@/domains/system/server/database-recovery.service';
export const runtime = 'nodejs';
export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!user.roles.includes('ADMIN'))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    return NextResponse.json(await databaseRecoveryRequest('GET'), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Không tải được trạng thái.' },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!user.roles.includes('ADMIN'))
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (
    !process.env.APP_URL ||
    request.headers.get('origin') !== new URL(process.env.APP_URL).origin
  )
    return NextResponse.json(
      { error: 'Origin không hợp lệ.' },
      { status: 403 },
    );
  if (Number(request.headers.get('content-length') || 0) > 4096)
    return NextResponse.json({ error: 'Yêu cầu quá dài.' }, { status: 413 });
  const reader = request.body?.getReader();
  let raw = '',
    size = 0;
  const decoder = new TextDecoder();
  if (reader) {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return NextResponse.json(
          { error: 'Yêu cầu quá dài.' },
          { status: 413 },
        );
      }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: 'Yêu cầu không hợp lệ.' },
      { status: 400 },
    );
  }
  if (
    !body ||
    ![
      'backup',
      'drill',
      'preflight',
      'switch',
      'preflight-recovery',
      'recover',
    ].includes(body.action) ||
    !['nas', 'supabase'].includes(body.provider) ||
    !Number.isSafeInteger(body.epoch) ||
    body.epoch < 0 ||
    (typeof body.confirmation !== 'undefined' &&
      typeof body.confirmation !== 'string') ||
    (typeof body.backupId !== 'undefined' && typeof body.backupId !== 'string')
  )
    return NextResponse.json(
      { error: 'Yêu cầu không hợp lệ.' },
      { status: 400 },
    );
  try {
    return NextResponse.json(
      await databaseRecoveryRequest('POST', {
        action: body.action,
        provider: body.provider,
        epoch: body.epoch,
        actor: user.id,
        ...(body.acknowledgeDataLoss === true
          ? { acknowledgeDataLoss: true }
          : {}),
        ...(body.confirmation ? { confirmation: body.confirmation } : {}),
        ...(body.backupId ? { backupId: body.backupId } : {}),
      }),
      { status: 202, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Không gửi được yêu cầu.' },
      { status: 409 },
    );
  }
}
