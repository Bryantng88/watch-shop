/** Header and content states are separate: white header labels never leak into the canvas. */
export const ADMIN_SIMPLE_PALETTES = {
 gray: {label:"Xám nhẹ",header:"#f1f5f9",headerText:"#334155",headerMuted:"#475569",headerActive:"#0f172a",headerSelected:"#e2e8f0",headerHover:"#e2e8f0",headerBorder:"#cbd5e1",search:"#ffffff",accent:"#475569",hover:"#f1f5f9",selected:"#e2e8f0",selectedHover:"#cbd5e1",ring:"#475569",border:"#94a3b8",solid:"#475569",solidHover:"#334155",solidPressed:"#1e293b"},
 blue: {label:"Xanh",header:"#2563eb",headerText:"#ffffff",headerMuted:"#eff6ff",headerActive:"#ffffff",headerSelected:"#1e40af",headerHover:"#1d4ed8",headerBorder:"#93c5fd",search:"#1d4ed8",accent:"#1d4ed8",hover:"#eff6ff",selected:"#dbeafe",selectedHover:"#bfdbfe",ring:"#2563eb",border:"#93c5fd",solid:"#2563eb",solidHover:"#1d4ed8",solidPressed:"#1e40af"},
 purple: {label:"Tím hệ thống",header:"#7c3aed",headerText:"#ffffff",headerMuted:"#ede9fe",headerActive:"#ffffff",headerSelected:"#5b21b6",headerHover:"#6d28d9",headerBorder:"#c4b5fd",search:"#6d28d9",accent:"#6d28d9",hover:"#f5f3ff",selected:"#ede9fe",selectedHover:"#ddd6fe",ring:"#7c3aed",border:"#c4b5fd",solid:"#7c3aed",solidHover:"#6d28d9",solidPressed:"#5b21b6"},
 teal: {label:"Xanh teal",header:"#0f766e",headerText:"#ffffff",headerMuted:"#ccfbf1",headerActive:"#ffffff",headerSelected:"#134e4a",headerHover:"#115e59",headerBorder:"#5eead4",search:"#115e59",accent:"#115e59",hover:"#f0fdfa",selected:"#ccfbf1",selectedHover:"#99f6e4",ring:"#0f766e",border:"#5eead4",solid:"#0f766e",solidHover:"#115e59",solidPressed:"#134e4a"},
} as const;
export type AdminSimplePalette = keyof typeof ADMIN_SIMPLE_PALETTES;
export const normalizeSimplePalette=(value:unknown):AdminSimplePalette=>typeof value==="string"&&Object.prototype.hasOwnProperty.call(ADMIN_SIMPLE_PALETTES,value)?value as AdminSimplePalette:"gray";
export function simplePaletteColors(key:AdminSimplePalette){
 const p=ADMIN_SIMPLE_PALETTES[key];
 return {buttonNeutralHover:`linear-gradient(180deg,${p.hover},${p.selected})`,interactionBorder:p.border,interactionHover:p.hover,headerSurface:p.header,headerText:p.headerText,link:p.accent,actionAccent:p.accent,rowHover:p.hover,focusSurface:p.selected,focusLabel:p.accent,focusDivider:p.border,focusRing:p.ring,actionSolid:p.solid,actionSolidHover:p.solidHover,actionSolidPressed:p.solidPressed,selectedHover:p.selectedHover};
}
