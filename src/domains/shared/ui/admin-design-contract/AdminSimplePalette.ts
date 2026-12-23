/** Header and content states are separate: white header labels never leak into the canvas. */
export const ADMIN_SIMPLE_PALETTES = {
 gray: {label:"Xám nhẹ",header:"#f1f5f9",headerText:"#334155",headerMuted:"#475569",headerActive:"#1d4ed8",headerHover:"#e2e8f0",headerHoverText:"#334155",headerHoverLine:"transparent",indicatorHeight:"2px",headerBorder:"#cbd5e1",search:"#ffffff",accent:"#475569",hover:"#f1f5f9",selected:"#e2e8f0",ring:"#475569",border:"#94a3b8",solid:"#475569",solidHover:"#334155",solidPressed:"#1e293b"},
 blue: {label:"Xanh",header:"#2563eb",headerText:"#ffffff",headerMuted:"#eff6ff",headerActive:"#fef3c7",headerHover:"#1d4ed8",headerHoverText:"#ffffff",headerHoverLine:"transparent",indicatorHeight:"2px",headerBorder:"#93c5fd",search:"#1d4ed8",accent:"#1d4ed8",hover:"#eff6ff",selected:"#dbeafe",ring:"#2563eb",border:"#93c5fd",solid:"#2563eb",solidHover:"#1d4ed8",solidPressed:"#1e40af"},
 purple: {label:"Tím hệ thống",header:"#8552e0",headerText:"#faf5ff",headerMuted:"#faf5ff",headerActive:"#ffffff",headerHover:"transparent",headerHoverText:"#ffffff",headerHoverLine:"rgba(255,255,255,.65)",indicatorHeight:"3px",headerBorder:"#d4c2f4",search:"#8958e1",accent:"#6d28d9",hover:"#f5f3ff",selected:"#ede9fe",ring:"#7c3aed",border:"#c4b5fd",solid:"#7c3aed",solidHover:"#6d28d9",solidPressed:"#5b21b6"},
 teal: {label:"Xanh teal",header:"#168078",headerText:"#f0fdfa",headerMuted:"#f0fdfa",headerActive:"#ffffff",headerHover:"transparent",headerHoverText:"#ffffff",headerHoverLine:"rgba(255,255,255,.65)",indicatorHeight:"3px",headerBorder:"#91ccc6",search:"#1b837b",accent:"#115e59",hover:"#f0fdfa",selected:"#ccfbf1",ring:"#0f766e",border:"#5eead4",solid:"#0f766e",solidHover:"#115e59",solidPressed:"#134e4a"},
} as const;
export type AdminSimplePalette = keyof typeof ADMIN_SIMPLE_PALETTES;
export const normalizeSimplePalette=(value:unknown):AdminSimplePalette=>typeof value==="string"&&Object.prototype.hasOwnProperty.call(ADMIN_SIMPLE_PALETTES,value)?value as AdminSimplePalette:"gray";
export function simplePaletteColors(key:AdminSimplePalette){
 const p=ADMIN_SIMPLE_PALETTES[key];
 return {buttonNeutralHover:`linear-gradient(180deg,${p.hover},${p.selected})`,interactionBorder:p.border,interactionHover:p.hover,headerSurface:p.header,headerText:p.headerText,link:p.accent,actionAccent:p.accent,rowHover:p.hover,focusSurface:p.selected,focusLabel:p.accent,focusDivider:p.border,focusRing:p.ring,actionSolid:p.solid,actionSolidHover:p.solidHover,actionSolidPressed:p.solidPressed,selectedHover:p.selected};
}
