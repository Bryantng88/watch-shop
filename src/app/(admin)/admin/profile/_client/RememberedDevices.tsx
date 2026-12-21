"use client";
import { useEffect, useState, useRef } from "react";
import { Laptop } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import styles from "./ProfileWorkspace.module.css";
type Device = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
};
export default function RememberedDevices() {
  const [devices, setDevices] = useState<Device[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    const controller = new AbortController();
    void fetch("/api/auth/devices", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Chưa tải được thiết bị đăng nhập.");
        const data = await response.json();
        if (live.current) setDevices(data.devices);
      })
      .catch((cause) => {
        if (live.current && !controller.signal.aborted) setError(cause.message);
      });
    return () => {
      live.current = false;
      controller.abort();
    };
  }, []);
  async function revoke(device: Device) {
    setBusy(device.id);
    setError("");
    try {
      const response = await fetch("/api/auth/devices", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: device.id }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Chưa đăng xuất được thiết bị.");
      if (data.current) {
        location.assign("/login");
        return;
      }
      if (live.current)
        setDevices((rows) => rows?.filter((row) => row.id !== device.id) || []);
    } catch (cause) {
      if (live.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Chưa đăng xuất được thiết bị.",
        );
    } finally {
      if (live.current) setBusy("");
    }
  }
  return (
    <section
      className={styles.section}
      aria-labelledby="remembered-devices-title"
    >
      <h2 id="remembered-devices-title" className={styles.heading}>
        <Laptop />
        Thiết bị đăng nhập
      </h2>
      <p className={styles.metadata}>
        Thiết bị được ghi nhớ sẽ tự gia hạn khi bạn dùng ứng dụng. Đăng xuất
        thiết bị không còn sử dụng ở đây.
      </p>
      {error && <p role="alert">{error}</p>}
      {!devices && !error && (
        <p role="status" className={styles.metadata}>
          Đang tải thiết bị…
        </p>
      )}
      {devices?.length === 0 && (
        <p className={styles.metadata}>Chưa có thiết bị được ghi nhớ.</p>
      )}
      <ul className="space-y-3">
        {devices?.map((device) => (
          <li
            key={device.id}
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <b className="text-sm">
                {device.label}
                {device.current ? " · Thiết bị này" : ""}
              </b>
              <p className={styles.metadata}>
                Lần dùng gần nhất:{" "}
                {new Intl.DateTimeFormat("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(new Date(device.lastUsedAt))}
              </p>
            </div>
            <AdminButton
              variant="danger"
              density="compact"
              disabled={Boolean(busy)}
              onClick={() => void revoke(device)}
            >
              {busy === device.id ? "Đang đăng xuất…" : "Đăng xuất"}
            </AdminButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
