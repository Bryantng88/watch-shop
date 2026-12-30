import { cn } from "@/lib/utils";
function exactDecimal(value: string) {
  const match = value.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  return `${match[1] === "-" ? "-" : ""}${new Intl.NumberFormat("vi-VN").format(BigInt(match[2]))}${fraction ? `,${fraction}` : ""}`;
}
/** Passive amount; never renders a button or link. Keep amount and currency together. */
export function AdminMoney({ amount, currency = "VND", className, precision }: { amount: number | string | null | undefined; currency?: string | null; className?: string; precision?: "exact" }) {
  const value = Number(amount ?? 0);
  const unit = String(currency || "VND").toUpperCase();
  const label = precision === "exact" && typeof amount === "string" ? exactDecimal(amount) : null;
  return <span className={cn("inline-flex items-baseline justify-end gap-1 whitespace-nowrap tabular-nums", className)}><span>{label ?? new Intl.NumberFormat("vi-VN").format(Number.isFinite(value) ? value : 0)}</span><span className="text-[0.8em] font-normal text-slate-500">{unit === "VND" ? "₫" : unit}</span></span>;
}
