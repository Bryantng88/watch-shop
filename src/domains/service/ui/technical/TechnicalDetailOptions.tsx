type TechnicalDetail = { id: string; area: string | null; name: string };

const areaLabels: Record<string, string> = {
  MOVEMENT: "Máy", CASE: "Vỏ", DIAL: "Mặt số", STRAP: "Dây",
  GLASS: "Kính", GENERAL: "Khác", BRACELET: "Dây",
};

/** Shared catalog hierarchy for shop and vendor selects; catalog order is preserved. */
export function TechnicalDetailOptions({ details, disabledIds = [] }: {
  details: readonly TechnicalDetail[];
  disabledIds?: readonly string[];
}) {
  const groups = Array.from(new Set(details.map(detail => detail.area || "GENERAL")));
  return groups.map(area => (
    <optgroup key={area} label={areaLabels[area] || area}>
      {details.filter(detail => (detail.area || "GENERAL") === area).map(detail => (
        <option key={detail.id} value={detail.id} disabled={disabledIds.includes(detail.id)}>{detail.name}</option>
      ))}
    </optgroup>
  ));
}
