"use client";

import type { ComponentProps } from "react";
import { AdminNavigationLoading } from "@/domains/shared/ui/admin-design-contract/AdminNavigationLoading";
import TradingWorkspace from "./TradingWorkspace";

/** Reuse permission-filtered navigation while Next streams the destination list. */
export function TradingRouteLoading({ selected }: Pick<ComponentProps<typeof TradingWorkspace>, "selected">) {
  return <TradingWorkspace selected={selected} entries={[]} navigationPending>
    <AdminNavigationLoading embedded />
  </TradingWorkspace>;
}
