import {
  AA_NORMAL_TEXT,
  contrastRatio,
  DEFAULT_THEME,
  REQUIRED_CONTRAST_PAIRS,
} from '@donate/shared/theme';
import postcss, { type Declaration } from 'postcss';

export const MAX_STYLES_BYTES = 32 * 1024;

const PROPERTY = /^--[a-z0-9-]{1,64}$/i;
const FORBIDDEN_VALUE =
  /url\s*\(|image-set|expression\s*\(|@import|javascript:|\\|<|>/i;

export type ThemeTokens = Readonly<Record<string, string>>;

export class StylesValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(issues.join(' '));
  }
}

/**
 * Lenient read of the `:root` custom properties in a stylesheet that
 * was already validated when it was saved.
 */
export function readThemeOverrides(
  css: null | string,
): Record<string, string> {
  const overrides: Record<string, string> = {};
  if (!css) {
    return overrides;
  }
  try {
    postcss.parse(css).walkDecls((decl) => {
      if (
        decl.parent?.type === 'rule' &&
        decl.parent.selector.trim() === ':root' &&
        PROPERTY.test(decl.prop)
      ) {
        overrides[decl.prop.toLowerCase()] = decl.value.trim();
      }
    });
  } catch {
    return {};
  }
  return overrides;
}

/**
 * Theme stylesheets (platform and organization) may only override CSS
 * custom properties on `:root`. This blocks remote resource loading,
 * selector-based content injection and layout tampering, and lets us
 * contrast-check the result against the `base` tokens it overrides.
 */
export function validateThemeStyles(
  css: string,
  base: ThemeTokens = DEFAULT_THEME,
): string {
  if (Buffer.byteLength(css, 'utf8') > MAX_STYLES_BYTES) {
    throw new StylesValidationError([
      `Stylesheet must be at most ${String(MAX_STYLES_BYTES / 1024)} KB.`,
    ]);
  }

  let root: postcss.Root;
  try {
    root = postcss.parse(css);
  } catch (error) {
    throw new StylesValidationError([
      `CSS could not be parsed: ${(error as Error).message}`,
    ]);
  }

  const issues: string[] = [];
  const overrides = new Map<string, string>();

  root.each((node) => {
    if (node.type === 'comment') {
      return;
    }
    if (
      node.type !== 'rule' ||
      node.selector.trim() !== ':root'
    ) {
      issues.push(
        'Only ":root { --custom-property: value; }" rules are allowed.',
      );
      return;
    }
    node.each((child) => {
      if (child.type === 'comment') {
        return;
      }
      if (child.type !== 'decl') {
        issues.push('Nested rules are not allowed.');
        return;
      }
      const decl: Declaration = child;
      if (!PROPERTY.test(decl.prop)) {
        issues.push(`"${decl.prop}" is not a custom property.`);
      } else if (FORBIDDEN_VALUE.test(decl.value)) {
        issues.push(
          `"${decl.prop}" contains a disallowed value.`,
        );
      } else {
        overrides.set(
          decl.prop.toLowerCase(),
          decl.value.trim(),
        );
      }
    });
  });

  issues.push(...checkContrast(overrides, base));
  if (issues.length) {
    throw new StylesValidationError([...new Set(issues)]);
  }
  return root.toString().trim() + '\n';
}

function checkContrast(
  overrides: Map<string, string>,
  base: ThemeTokens,
): string[] {
  const tokens = new Map([
    ...Object.entries(base),
    ...overrides,
  ]);
  const issues: string[] = [];
  for (const [fg, bg] of REQUIRED_CONTRAST_PAIRS) {
    if (!overrides.has(fg) && !overrides.has(bg)) {
      continue;
    }
    const ratio = contrastRatio(
      resolveToken(fg, tokens) ?? '',
      resolveToken(bg, tokens) ?? '',
    );
    if (ratio === null) {
      issues.push(
        `${fg} and ${bg} must be hex colours so contrast can be verified.`,
      );
    } else if (ratio < AA_NORMAL_TEXT) {
      issues.push(
        `${fg} on ${bg} has contrast ${ratio.toFixed(2)}:1; at least ${String(AA_NORMAL_TEXT)}:1 is required.`,
      );
    }
  }
  return issues;
}

function resolveToken(
  name: string,
  tokens: Map<string, string>,
  depth = 0,
): string | undefined {
  const value = tokens.get(name);
  const reference = /^var\(\s*(--[a-z0-9-]+)\s*\)$/i.exec(
    value ?? '',
  );
  if (reference?.[1] && depth < 8) {
    return resolveToken(
      reference[1].toLowerCase(),
      tokens,
      depth + 1,
    );
  }
  return value;
}
