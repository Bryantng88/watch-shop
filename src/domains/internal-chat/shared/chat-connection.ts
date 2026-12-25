export type ChatConnection = "online" | "reconnecting" | "offline";

export function isChatCancellation(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || /signal is aborted without reason/i.test(error.message));
}

export function isChatConnectionError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const status = "status" in error ? Number(error.status) : NaN;
  return status === 0 || status === 408 || status === 429 || status >= 500 ||
    error instanceof Error && /failed to fetch|fetch failed|networkerror|load failed|network request failed/i.test(error.message);
}

export function chatErrorMessage(error: unknown, fallback: string) {
  if (isChatCancellation(error)) return "";
  const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
  if (status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (status === 403) return "Bạn không còn quyền thực hiện thao tác này.";
  if (isChatConnectionError(error)) return "Kết nối tạm gián đoạn. Vui lòng thử lại.";
  if (error instanceof TypeError || error instanceof SyntaxError) return fallback;
  return error instanceof Error && error.message ? error.message : fallback;
}

export function chatPollDelay(connection: ChatConnection, attempts: number, visible: boolean, live: boolean) {
  if (!visible) return 20000;
  if (connection === "offline") return 15000;
  if (connection === "reconnecting") return Math.min(15000, 3000 * 2 ** Math.min(Math.max(0, attempts), 3));
  return live ? 1000 : 3000;
}
