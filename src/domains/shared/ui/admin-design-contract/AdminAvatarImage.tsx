"use client";

import { useState } from "react";

/** Keep the identity legible when an old or unavailable avatar cannot load. */
export function AdminAvatarImage({ src, fallback }: { src: string; fallback: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailedSrc(src)} />;
}
