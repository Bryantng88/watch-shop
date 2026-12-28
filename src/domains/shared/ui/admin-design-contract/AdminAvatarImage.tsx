"use client";

import { useState, type ReactNode } from "react";

/** Keep the identity legible when an old or unavailable avatar cannot load. */
export function AdminAvatarImage({ src, fallback, alt = "", loading }: { src: string; fallback: ReactNode; alt?: string; loading?: "eager" | "lazy" }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={loading} className="h-full w-full object-cover" onError={() => setFailedSrc(src)} />;
}
