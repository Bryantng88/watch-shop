"use client";

import { useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { notify } from "@/lib/notify";
import type { ChatStore } from "./chat-store";

export function ChatSoundControl({ store, disabled = false }: { store: ChatStore; disabled?: boolean }) {
  const sound = store.sound;
  const enabled = useSyncExternalStore(sound.subscribe, sound.getSnapshot, sound.getServerSnapshot);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    const next = !enabled;
    try {
      if (!await sound.setEnabled(next)) notify.warning("Trình duyệt chưa cho phát âm thanh. Hãy thử lại sau khi kiểm tra quyền âm thanh của trang.");
      else if (next) await sound.preview();
    } finally { setBusy(false); }
  }
  return <>
    <AdminButton type="button" variant="quiet" disabled={disabled || busy} onClick={()=>void toggle()}>
      {enabled ? <Volume2 size={16}/> : <VolumeX size={16}/>}{enabled ? "Tắt âm báo trên web" : "Bật âm báo trên web"}
    </AdminButton>
    {enabled && <AdminButton type="button" variant="quiet" disabled={disabled || busy} onClick={()=>{void sound.preview().then(ok=>{if(!ok && sound.getSnapshot())notify.warning("Chưa phát được âm báo. Kiểm tra âm lượng và quyền âm thanh của trang.");});}}>Nghe thử âm báo</AdminButton>}
  </>;
}
