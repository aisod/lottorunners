import { describe, expect, it } from "vitest";
import { colors } from "../../apps/mobile/src/ui/theme";

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map((part) => {
    const value = parseInt(part, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
describe("mobile theme contrast", () => {
  it("meets text and border contrast on their backgrounds", () => {
    expect(contrast(colors.mute, colors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.muted, colors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.body, colors.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.hairline, colors.canvas)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.border, colors.canvas)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.chipSelectedText, colors.primarySoft)).toBeGreaterThanOrEqual(4.5);
    expect(colors.tileBackground).toBe("#EEF2F7");
  });
});
