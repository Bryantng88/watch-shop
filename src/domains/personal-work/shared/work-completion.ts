import { z } from "zod";
import type { CalendarSaveResult } from "./calendar-save-result";

export const personalWorkCompletionInput = z.object({
  id: z.string().min(1).max(128).regex(/^[\w-]+$/),
  status: z.enum(["DONE", "TODO"]),
  finalizeChecklist: z.boolean().default(false),
}).strict().refine(input => !input.finalizeChecklist || input.status === "DONE");

export type PersonalWorkCompletionResult = CalendarSaveResult | {
  ok: false;
  code: "PURCHASE_REQUEST_RESULT_REQUIRED" | "PURCHASE_REQUEST_ALREADY_CLOSED";
  error: string;
};
