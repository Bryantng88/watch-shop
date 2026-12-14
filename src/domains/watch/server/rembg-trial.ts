import { spawn } from "node:child_process";
import path from "node:path";
import { accessSync, constants, readFileSync } from "node:fs";

const LIMIT = 30 * 1024 * 1024;
let running = false;
export class RembgUnavailableError extends Error {}

// Legacy trial flags remain staging-only. The normal runtime uses a general flag.
export function rembgTrialConfig(env: NodeJS.ProcessEnv = process.env) {
  let staging = false;
  try {
    const db = new URL(env.DATABASE_URL ?? "");
    staging = db.hostname === "watch-shop-staging-db" && db.pathname === "/watch_shop_storefront_staging";
  } catch { /* general enablement does not depend on a database URL */ }
  const enabled = env.WATCH_REMBG_ENABLED !== undefined
    ? env.WATCH_REMBG_ENABLED === "1"
    : env.WATCH_REMBG_TRIAL_ENABLED === "1" && staging;
  if (!enabled) throw new RembgUnavailableError("rembg chưa được bật trên bản chạy này.");
  let modelSha = env.WATCH_REMBG_MODEL_SHA256;
  if (modelSha === undefined) {
    try { modelSha = readFileSync("/opt/rembg/models/u2net.sha256", "utf8").trim(); }
    catch { throw new RembgUnavailableError("Bản chạy này chưa có model rembg."); }
  }
  if (!/^[a-f0-9]{64}$/.test(modelSha)) throw new RembgUnavailableError("Phiên bản model rembg không hợp lệ.");
  return { modelSha };
}

export function rembgAvailable() {
  try {
    rembgTrialConfig();
    accessSync("/opt/rembg/bin/python", constants.X_OK);
    accessSync("/opt/rembg/models/u2net.onnx", constants.R_OK);
    accessSync(path.join(process.cwd(), "ops/rembg/segment.py"), constants.R_OK);
    return true;
  } catch { return false; }
}

export async function segmentWithRembg(bytes: Uint8Array) {
  const config = rembgTrialConfig();
  if (!bytes.length || bytes.length > LIMIT) throw new Error("Ảnh nguồn rembg vượt giới hạn 30 MB.");
  if (running) throw new Error("rembg đang xử lý một ảnh khác. Vui lòng thử lại sau.");
  running = true;
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      const child = spawn("/opt/rembg/bin/python", ["-I", path.join(process.cwd(), "ops/rembg/segment.py")], {
        shell: false,
        env: { NODE_ENV: "production", PATH: "/opt/rembg/bin:/usr/bin:/bin", HOME: "/tmp", U2NET_HOME: "/opt/rembg/models", WATCH_REMBG_MODEL_SHA256: config.modelSha, OMP_NUM_THREADS: "1", OPENBLAS_NUM_THREADS: "1", MKL_NUM_THREADS: "1", NUMBA_DISABLE_JIT: "1" },
        stdio: ["pipe", "pipe", "pipe"],
      });
      const chunks: Buffer[] = [];
      let size = 0, settled = false;
      let failure: Error | undefined;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(new Uint8Array(Buffer.concat(chunks)));
      };
      const fail = (error: Error) => { failure ??= error; child.kill("SIGKILL"); };
      const timer = setTimeout(() => fail(new Error("rembg xử lý quá 90 giây. Ảnh gốc được giữ nguyên.")), 90_000);
      child.stdout.on("data", (chunk: Buffer) => { if (failure) return; size += chunk.length; if (size > LIMIT) fail(new Error("Kết quả rembg vượt giới hạn.")); else chunks.push(chunk); });
      child.stderr.resume();
      child.stdin.on("error", () => fail(new Error("Không gửi được ảnh tới rembg.")));
      child.on("error", () => finish(new Error("Bản chạy này chưa có rembg. Kiểm tra Python/model trong image đang chạy.")));
      child.on("close", code => failure ? finish(failure) : code === 0 && size ? finish() : finish(new Error("rembg không xử lý được ảnh. Ảnh gốc được giữ nguyên.")));
      child.stdin.end(bytes);
    });
  } finally { running = false; }
}

