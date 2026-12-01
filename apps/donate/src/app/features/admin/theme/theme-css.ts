import {
  DEFAULT_THEME,
  parseHexColor,
} from '@donate/shared/theme';

export type ThemeValues = Record<string, string>;

const DECLARATION = /(--[a-z0-9-]+)\s*:\s*([^;}]+)\s*;?/gi;

/**
 * Builds the `:root` override stylesheet: only colors that differ
 * from `base` (the colors inherited when nothing is overridden),
 * plus any other custom properties kept as-is. Returns null when
 * nothing is overridden.
 */
export function buildThemeCss(
  colors: ThemeValues,
  extra: ThemeValues,
  base: Readonly<ThemeValues> = DEFAULT_THEME,
): null | string {
  const lines: string[] = [];
  for (const [name, value] of Object.entries(colors)) {
    const normalized = value.trim().toLowerCase();
    if (normalized && normalized !== base[name]?.toLowerCase()) {
      lines.push(`  ${name}: ${normalized};`);
    }
  }
  for (const [name, value] of Object.entries(extra)) {
    lines.push(`  ${name}: ${value};`);
  }
  return lines.length
    ? `:root {\n${lines.join('\n')}\n}\n`
    : null;
}

/** Reads `--name: value` declarations from a theme stylesheet. */
export function parseThemeCss(css: null | string): ThemeValues {
  const values: ThemeValues = {};
  for (const [, name, value] of (css ?? '').matchAll(
    DECLARATION,
  )) {
    if (name && value) values[name.toLowerCase()] = value.trim();
  }
  return values;
}

/** Default colors overlaid with the color overrides in `css`. */
export function resolveTheme(css: null | string): ThemeValues {
  const parsed = parseThemeCss(css);
  return Object.fromEntries(
    Object.entries(DEFAULT_THEME).map(([name, value]) => [
      name,
      parsed[name] ?? value,
    ]),
  );
}

/** Expands `#abc` to `#aabbcc` for `<input type="color">`. */
export function toSixDigitHex(value: string): null | string {
  const rgb = parseHexColor(value);
  if (!rgb) return null;
  return (
    '#' +
    rgb.map((c) => c.toString(16).padStart(2, '0')).join('')
  );
}

/** One darken/lighten step: #111111. */
export const COLOR_STEP = 0x11;

/**
 * Adds `delta` to each RGB channel, clamped to 00–ff. Returns null
 * when `value` is not a hex color.
 */
export function shiftHex(
  value: string,
  delta: number,
): null | string {
  const rgb = parseHexColor(value);
  if (!rgb) return null;
  return (
    '#' +
    rgb
      .map((c) =>
        Math.min(255, Math.max(0, c + delta))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
