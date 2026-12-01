/** Use live post/watch links, never the editable title or an old content snapshot. */
export function isMultiWatchThemePost(contentJson: unknown, watches: readonly { watchId: string }[]) {
  if (!contentJson || typeof contentJson !== "object" || Array.isArray(contentJson)) return false;
  const theme = (contentJson as Record<string, unknown>).theme;
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) return false;
  const label = (theme as Record<string, unknown>).label;
  return typeof label === "string" && Boolean(label.trim()) && new Set(watches.map(watch => watch.watchId).filter(Boolean)).size > 1;
}
