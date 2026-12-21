"use client";

import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { useEffect, useRef, useState } from "react";

function isInstalledApplication() {
    return window.matchMedia("(display-mode: standalone), (display-mode: minimal-ui)").matches || Boolean((navigator as Navigator & {standalone?: boolean}).standalone);
}

export default function LoginForm({ localAutoLogin = false, destination = "/admin/dashboard" }: { localAutoLogin?: boolean; destination?: string }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [rememberDevice, setRememberDevice] = useState(false);
    const rememberChosen = useRef(false);
    useEffect(() => {
        if (!rememberChosen.current) setRememberDevice(isInstalledApplication());
    }, []);
    const [error, setError] = useState("");
    const [autoLoggingIn, setAutoLoggingIn] = useState(localAutoLogin);
    const [submitting,setSubmitting]=useState(false);

    useEffect(() => {
        if (!localAutoLogin) return;
        const controller = new AbortController();
        void (async () => {
            try {
                const response = await fetch("/api/auth/local-login", {
                    method: "POST",
                    signal: controller.signal,
                    credentials: "same-origin",
                });
                if (!response.ok) throw new Error("Không thể tự đăng nhập local. Bạn vẫn có thể đăng nhập bằng mật khẩu.");
                if (!controller.signal.aborted) window.location.replace(destination);
            } catch (cause) {
                if (!controller.signal.aborted) {
                    setError(cause instanceof Error ? cause.message : "Không thể tự đăng nhập local.");
                    setAutoLoggingIn(false);
                }
            }
        })();
        return () => controller.abort();
    }, [localAutoLogin,destination]);

    async function onSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError("");

        if(submitting||autoLoggingIn)return;
        setSubmitting(true);
        try {
            const res = await fetch("/api/auth/login", {
                method: "POST", body: JSON.stringify({ identifier: email, password, rememberDevice: rememberChosen.current ? rememberDevice : isInstalledApplication() }),
                headers: { "Content-Type": "application/json" },
            });
            if (!res.ok) {
                const data = await res.json();
                setError(data.error ?? "Không đăng nhập được.");
                return;
            }
            const result = await res.json();
            window.location.assign(result.user?.homePath === "/vendor/technical" ? "/vendor/technical" : destination);
        } catch { setError("Không kết nối được. Kiểm tra mạng rồi thử lại nhé."); }
        finally { setSubmitting(false); }
    }

    return (
        <form
            onSubmit={onSubmit}
            className="w-80 bg-white p-6 rounded shadow space-y-4"
        >
            <h1 className="text-lg font-semibold text-center">Đăng nhập</h1>
            {autoLoggingIn && <p role="status" className="text-sm text-center text-gray-600">Đang đăng nhập local…</p>}

            {error && <div className="text-sm text-red-600">{error}</div>}

            <input
                type="text"
                disabled={autoLoggingIn||submitting}
                aria-label="Tên đăng nhập" autoComplete="username" required
                placeholder="Tên đăng nhập hoặc email"
                className="w-full border rounded px-3 py-2 text-base"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />

            <input
                type="password"
                disabled={autoLoggingIn||submitting}
                aria-label="Mật khẩu" autoComplete="current-password" required
                placeholder="Password"
                className="w-full border rounded px-3 py-2 text-base"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
            />

            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={rememberDevice} disabled={autoLoggingIn||submitting} onChange={e => {rememberChosen.current=true;setRememberDevice(e.target.checked);}} className="h-4 w-4 accent-slate-900" />
                Ghi nhớ thiết bị này trong 30 ngày
            </label>

            <AdminButton variant="primary" disabled={autoLoggingIn||submitting} className="w-full bg-black text-white py-2 rounded disabled:opacity-50">
                Đăng nhập
            </AdminButton>
        </form>
    );
}

