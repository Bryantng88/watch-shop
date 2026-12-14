export type DialColorAdjustment = {
  enabled: true;
  version?: 2;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strength: number;
  brightness: number;
  target: string;
};
export const DEFAULT_DIAL_COLOR: DialColorAdjustment = {
  enabled: true,
  x: 50,
  y: 50,
  width: 40,
  height: 40,
  angle: 0,
  strength: 60,
  brightness: -8,
  target: "#173b61",
};
const bounded = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : fallback;
export function normalizeDialColor(
  value: unknown,
): DialColorAdjustment | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("enabled" in value) ||
    value.enabled !== true
  )
    return undefined;
  const v = value as Record<string, unknown>,
    d = DEFAULT_DIAL_COLOR;
  return {
    enabled: true,
    version: 2,
    x: bounded(v.x, d.x, 0, 100),
    y: bounded(v.y, d.y, 0, 100),
    width: bounded(v.width, d.width, 2, 100),
    height: bounded(v.height, d.height, 2, 100),
    angle: bounded(v.angle, d.angle, -180, 180),
    strength: bounded(v.strength, d.strength, 0, 100),
    brightness: bounded(v.brightness, d.brightness, -20, 20),
    target:
      typeof v.target === "string" && /^#[0-9a-f]{6}$/i.test(v.target)
        ? v.target.toLowerCase()
        : d.target,
  };
}
