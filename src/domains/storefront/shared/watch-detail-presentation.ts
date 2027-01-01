import type { PublicWatchDetail, PublicWatchSpec } from '../contracts';

const englishLabels: Record<string, string> = {
  model: 'Model',
  reference: 'Reference',
  caseShape: 'Case shape',
  caseSize: 'Case size',
  caseMaterial: 'Case material',
  dialColor: 'Dial color',
  dialFinish: 'Dial finish',
  crystal: 'Crystal',
  movement: 'Movement',
  calibre: 'Calibre',
  powerReserve: 'Power reserve',
  waterResistance: 'Water resistance',
  bracelet: 'Bracelet',
  strapMaterial: 'Strap material',
  buckle: 'Buckle',
};
const terms: Record<string, [string, string]> = {
  AUTOMATIC: ['Tự động', 'Automatic'],
  HAND_WOUND: ['Lên cót tay', 'Hand-wound'],
  QUARTZ: ['Quartz', 'Quartz'],
  STAINLESS_STEEL: ['Thép không gỉ', 'Stainless steel'],
  ROUND: ['Tròn', 'Round'],
  SQUARE: ['Vuông', 'Square'],
  RECTANGULAR: ['Chữ nhật', 'Rectangular'],
  TONNEAU: ['Tonneau', 'Tonneau'],
  LEATHER: ['Dây da', 'Leather'],
  BRACELET: ['Dây kim loại', 'Bracelet'],
  SAPPHIRE: ['Sapphire', 'Sapphire'],
  MINERAL: ['Kính khoáng', 'Mineral'],
};

/** Presentation of the existing public DTO only; no additional inventory or cost reads. */
export function watchDetailSpecs(
  specs: PublicWatchSpec[],
  locale: 'vi' | 'en'
): PublicWatchSpec[] {
  return specs
    .filter((spec) => spec.value.trim())
    .map((spec) => ({
      ...spec,
      label:
        locale === 'en' ? (englishLabels[spec.key] ?? spec.label) : spec.label,
      value:
        terms[spec.value]?.[locale === 'en' ? 1 : 0] ??
        spec.value.replaceAll('_', ' '),
    }));
}

export function watchQuickSpecs(
  watch: Pick<PublicWatchDetail, 'specs'>,
  locale: 'vi' | 'en'
) {
  const specs = watchDetailSpecs(watch.specs, locale);
  return ['caseSize', 'movement', 'bracelet'].flatMap((key) => {
    const spec =
      specs.find((item) => item.key === key) ??
      (key === 'bracelet'
        ? specs.find((item) => item.key === 'strapMaterial')
        : undefined);
    return spec ? [spec] : [];
  });
}
