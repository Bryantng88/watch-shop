import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_DARK_COLORS as dark, ADMIN_UI_FOUNDATION as f } from "./admin-ui.foundation";

function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}
test("Dark retains readable text, metadata and status pairs without recoloring media", () => {
  for (const background of [dark.canvas, dark.softSurface]) {
    for (const text of [dark.text, dark.body, dark.muted]) assert.ok(contrast(text, background) >= 4.5, `${text} on ${background}`);
  }
  for (const [text, background] of [[dark.success, dark.successSurface], [dark.danger, dark.dangerSurface], [dark.attention, dark.attentionSurface], [dark.link, dark.focusSurface]]) {
    assert.ok(contrast(text, background) >= 4.5, `${text} on ${background}`);
  }
  assert.ok(contrast(f.primaryAction.foreground, f.primaryAction.background) >= 4.5);
  for (const [key, value] of Object.entries(f.colors)) assert.ok(value.startsWith(`var(--admin-color-${key}, #`), key);
});
