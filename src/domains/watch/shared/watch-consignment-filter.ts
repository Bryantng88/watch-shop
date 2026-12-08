/** Current Product state, not historical acquisition/consignment documents. */
export function watchConsignmentFilter(value?: string) {
  const all = ["CONSIGNED_FROM", "CONSIGNED_TO"] as const;
  switch (String(value ?? "").trim().toUpperCase()) {
    case "IN": return { statuses: [all[0]], exclude: false };
    case "OUT": return { statuses: [all[1]], exclude: false };
    case "ANY": return { statuses: [...all], exclude: false };
    case "NONE": return { statuses: [...all], exclude: true };
    default: return null;
  }
}
