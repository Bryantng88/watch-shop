export function normalizeTechnicalArea(value?: string | null) {
    const raw = String(value ?? "").trim().toUpperCase();

    const map: Record<string, string> = {
        CASE: "CASE",
        "VỎ": "CASE",
        VO: "CASE",

        MOVEMENT: "MOVEMENT",
        "MÁY": "MOVEMENT",
        MAY: "MOVEMENT",

        CROWN: "CROWN",
        "NÚM": "CROWN",
        NUM: "CROWN",

        CRYSTAL: "CRYSTAL",
        GLASS: "CRYSTAL",
        "KÍNH": "CRYSTAL",
        KINH: "CRYSTAL",

        DIAL: "DIAL",
        "MẶT SỐ": "DIAL",
        "MAT SO": "DIAL",

        HANDS: "HANDS_MARKERS",
        HANDS_MARKERS: "HANDS_MARKERS",
        HAND_MARKERS: "HANDS_MARKERS",
        KIM: "HANDS_MARKERS",
        KIM_COC: "HANDS_MARKERS",

        BRACELET: "BRACELET",
        STRAP: "BRACELET",
        "DÂY": "BRACELET",
        DAY: "BRACELET",

        GENERAL: "GENERAL",
        "TỔNG QUÁT": "GENERAL",
        "TONG QUAT": "GENERAL",
    };

    return map[raw] ?? raw;
}
