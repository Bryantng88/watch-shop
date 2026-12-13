import 'server-only';
import type { DatabaseRecoveryStatus } from '../shared/database-recovery';

export async function databaseRecoveryRequest(
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
): Promise<DatabaseRecoveryStatus | { id: string; status: string }> {
  const endpoint = process.env.DATABASE_RECOVERY_CONTROL_URL,
    secret = process.env.DATABASE_RECOVERY_CONTROL_SECRET;
  if (!endpoint || !secret || secret.length < 32)
    throw new Error('Chưa cấu hình dịch vụ sao lưu và phục hồi database.');
  const url = new URL(endpoint);
  // The destination is host configuration, never a browser-supplied URL. Keep
  // this operational service inside the private container network.
  if (
    url.protocol !== 'http:' ||
    url.hostname !== 'database-recovery' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Cấu hình dịch vụ phục hồi không hợp lệ.');
  let response: Response;
  try {
    response = await fetch(
      new URL(method === 'GET' ? '/status' : '/operations', url),
      {
        method,
        headers: {
          'x-recovery-secret': secret,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      },
    );
  } catch {
    throw new Error(
      'Không kết nối được dịch vụ phục hồi. Database hiện tại không bị thay đổi.',
    );
  }
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? 'Đang có thao tác khác hoặc cần kiểm tra phục hồi trước khi tiếp tục.'
        : 'Dịch vụ phục hồi từ chối yêu cầu. Hãy tải lại trạng thái và kiểm tra điều kiện chuyển đổi.',
    );
  return await response.json();
}
