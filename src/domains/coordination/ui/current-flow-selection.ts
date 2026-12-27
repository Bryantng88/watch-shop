/** Bulk commands must use authoritative visible rows, including their latest actions. */
export function currentFlowSelection<T extends { id: string }>(
  visibleItems: readonly T[],
  selectedIds: readonly string[],
): T[] {
  const selected = new Set(selectedIds);
  return visibleItems.filter((item) => selected.has(item.id));
}
