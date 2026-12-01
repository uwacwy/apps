/** WCAG 2.x contrast helpers shared by the theme editor and the API. */

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Returns the contrast ratio, or null when either colour is not hex. */
export function contrastRatio(
  foreground: string,
  background: string,
): null | number {
  const fg = parseHexColor(foreground);
  const bg = parseHexColor(background);
  if (!fg || !bg) {
    return null;
  }
  const [light, dark] = [
    relativeLuminance(fg),
    relativeLuminance(bg),
  ].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export function parseHexColor(
  value: string,
): [number, number, number] | null {
  const hex = value.trim();
  if (!HEX.test(hex)) {
    return null;
  }
  const digits =
    hex.length === 4
      ? hex.slice(1).replace(/./g, '$&$&')
      : hex.slice(1);
  return [
    parseInt(digits.slice(0, 2), 16),
    parseInt(digits.slice(2, 4), 16),
    parseInt(digits.slice(4, 6), 16),
  ];
}

export function relativeLuminance([r, g, b]: [
  number,
  number,
  number,
]): number {
  return (
    0.2126 * channel(r) +
    0.7152 * channel(g) +
    0.0722 * channel(b)
  );
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * Semantic colour pairs that must meet WCAG AA (4.5:1) for normal text.
 * [foreground, background]
 */
export const REQUIRED_CONTRAST_PAIRS: readonly (readonly [
  string,
  string,
])[] = [
  ['--color-text', '--color-surface'],
  ['--color-on-surface-alt', '--color-surface-alt'],
  ['--color-on-primary', '--color-primary'],
  ['--color-on-primary', '--color-primary-strong'],
  ['--color-link', '--color-surface'],
  ['--color-on-accent', '--color-accent'],
  ['--color-on-accent', '--color-accent-strong'],
  ['--color-on-danger', '--color-danger'],
  ['--color-on-danger', '--color-danger-strong'],
  ['--color-danger', '--color-surface'],
];

export const AA_NORMAL_TEXT = 4.5;
