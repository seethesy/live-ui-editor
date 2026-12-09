// Color contrast, so an editor can't make text unreadable (WCAG AA, 4.5:1).

export const MIN_CONTRAST = 4.5;
export const DEFAULT_TEXT_COLOR = "#1f2933";
export const DEFAULT_BACKGROUND_COLOR = "#ffffff";

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** WCAG contrast ratio between two `#rrggbb` colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export type ColorStyle = { text?: string; background?: string };

/**
 * Whether a style keeps text readable. When only one color is set it is
 * checked against the default of the other.
 */
export function styleContrastOk(
  style: ColorStyle | undefined,
  defaults: { text: string; background: string } = { text: DEFAULT_TEXT_COLOR, background: DEFAULT_BACKGROUND_COLOR },
): boolean {
  if (!style || (!style.text && !style.background)) return true;
  return contrastRatio(style.text ?? defaults.text, style.background ?? defaults.background) >= MIN_CONTRAST;
}

/** White or dark text, whichever reads better on a background. */
export function readableTextOn(background: string): string {
  return contrastRatio("#ffffff", background) >= contrastRatio(DEFAULT_TEXT_COLOR, background) ? "#ffffff" : DEFAULT_TEXT_COLOR;
}
