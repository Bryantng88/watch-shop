"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { recordPersonalWorkViewedAction } from "../actions/personal-work.actions";

/** Mounted only inside the loaded, visible detail, never in list/calendar reads. */
export function PersonalWorkViewedReceipt({ workId }: { workId: string }) {
  const [retry, setRetry] = useState(0), [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true, started = false;
    const record = () => {
      if (document.visibilityState === "hidden" || started) return;
      started = true;
      void recordPersonalWorkViewedAction(workId).then(() => { if (active) setFailed(false); }).catch(() => { if (active) setFailed(true); });
    };
    setFailed(false); record(); document.addEventListener("visibilitychange", record);
    return () => { active = false; document.removeEventListener("visibilitychange", record); };
  }, [workId, retry]);
  return failed ? <p role="status" className="text-xs text-slate-500">Chưa ghi nhận được trạng thái đã xem.<AdminButton variant="quiet" density="compact" type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</AdminButton></p> : null;
}
