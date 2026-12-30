/** Required field convention shared by admin forms; the control owns validation semantics. */
export function AdminRequiredMark() {
  return <span aria-hidden="true" className="ml-1 text-rose-700">*</span>;
}
