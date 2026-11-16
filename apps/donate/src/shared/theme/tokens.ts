/**
 * Default semantic theme tokens (United Way Brand Guidelines v1.4 palette).
 * Mirrored in `src/styles/_tokens.scss`; a unit test keeps them in sync.
 * Used server-side to contrast-check organization overrides.
 */
export const DEFAULT_THEME: Readonly<Record<string, string>> = {
  '--color-accent': '#ffba00',
  '--color-border': '#646567',
  '--color-focus': '#21296b',
  '--color-link': '#0044b5',
  '--color-on-accent': '#221e1f',
  '--color-on-primary': '#ffffff',
  '--color-primary': '#0044b5',
  '--color-primary-strong': '#21296b',
  '--color-surface': '#ffffff',
  '--color-surface-alt': '#a7d2ff',
  '--color-text': '#221e1f',
  '--color-text-muted': '#646567',
};
