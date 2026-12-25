export type AdminChatBubbleStyle = "soft" | "vivid";

/** Presentation only; shared by profile previews and every chat surface. */
export const ADMIN_CHAT_BUBBLE_STYLES = {
  soft: {
    label: "Nhẹ nhàng",
    surface: "#eaf3ff",
    text: "#163e68",
    muted: "#496a8d",
    link: "#1d4ed8",
  },
  vivid: {
    label: "Nổi bật",
    surface: "linear-gradient(120deg, #7b22ff, #5138ff)",
    text: "#ffffff",
    muted: "#eeeaff",
    link: "#ffffff",
  },
} as const;

export const normalizeChatBubbleStyle = (value: string | null): AdminChatBubbleStyle =>
  value === "vivid" ? "vivid" : "soft";
