import { Component, computed, input } from '@angular/core';
import { parseHexColor } from '@donate/shared/theme';

import type { ThemeValues } from './theme-css';

/**
 * Live sample of a page drawn with the given colors. The sample is
 * purely visual (hidden from assistive technology and inert); the
 * editor's contrast table conveys the same information as text.
 */
@Component({
  host: { '[style]': 'variables()' },
  selector: 'app-theme-preview',
  styles: `
    :host {
      display: block;
    }

    figure {
      margin: 0;
    }

    figcaption {
      font-weight: 700;
      margin-block-end: var(--space-2);
    }

    .page-wrap {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      color: var(--color-text);
      overflow: hidden;
      margin: var(--space-2) 0;
    }

    .header {
      background: var(--color-primary);
      color: var(--color-on-primary);
      font-family: var(--font-heading);
      font-size: 1.25rem;
      font-weight: 700;
      padding: var(--space-2) var(--space-3);
      text-transform: uppercase;
    }

    .hero {
      background: var(--color-surface-alt);
      color: var(--color-on-surface-alt);
      padding: var(--space-3);
    }

    .heading {
      display: block;
      font-family: var(--font-heading);
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1.2;
      text-transform: uppercase;
    }

    .body {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-3);
    }

    .link {
      color: var(--color-link);
      text-decoration: underline;
    }

    .muted {
      color: var(--color-text-muted);
    }

    .error {
      color: var(--color-danger);
      font-weight: 700;
    }

    .row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }

    .button {
      cursor: default;
    }

    .button--hover {
      background: var(--color-primary-strong);
    }

    .button--accent-hover {
      background: var(--color-accent-strong);
      color: var(--color-on-accent);
    }

    .button--danger {
      background: var(--color-danger);
      color: var(--color-on-danger);
    }

    .button--danger-hover {
      background: var(--color-danger-strong);
      color: var(--color-on-danger);
    }

    .control {
      background: var(--color-surface);
      border: 2px solid var(--color-border);
      border-radius: var(--radius);
      min-inline-size: 10rem;
      padding: var(--space-1) var(--space-2);
    }

    .control--focus {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    .horizontal-rule {
      border: 1px solid var(--color-border);
      display: block;
      width: 100%;
      height: 0;
    }
  `,
  template: `
    <figure>
      <figcaption i18n="@@themePreviewCaption">
        Preview
      </figcaption>
      <p class="field__hint" i18n="@@themePreviewHint">
        A sample page drawn with these colors. Invalid colors
        show their inherited value. The contrast table lists
        every text and background combination.
      </p>
      <div aria-hidden="true" class="page-wrap" inert>
        <div class="header">{{ siteName() }}</div>
        <div class="hero">
          <span class="heading" i18n="@@themePreviewHeading"
            >Give where you work</span
          >
          <span i18n="@@themePreviewHeroText"
            >Text on the alternate background.</span
          >
        </div>
        <div class="body">
          <span i18n="@@themePreviewText"
            >Body text with <span class="link">a link</span> in
            it.</span
          >
          <hr class="horizontal-rule" />
          <span class="muted" i18n="@@themePreviewMuted"
            >Secondary text, such as hints.</span
          >
          <div class="row">
            <span class="button" i18n="@@themePreviewPrimary"
              >Primary</span
            >
            <span
              class="button button--hover"
              i18n="@@themePreviewPrimaryHover"
              >Primary (hover)</span
            >
          </div>
          <div class="row">
            <span
              class="button button--danger"
              i18n="@@themePreviewDanger"
              >Danger</span
            >
            <span
              class="button button--danger-hover"
              i18n="@@themePreviewDangerHover"
              >Danger (hover)</span
            >
          </div>
          <div class="row">
            <span
              class="button button--accent"
              i18n="@@themePreviewAccent"
              >Accent</span
            >
            <span
              class="button button--accent-hover"
              i18n="@@themePreviewAccentHover"
              >Accent (hover)</span
            >
          </div>
          <div class="row">
            <span
              class="control control--focus"
              i18n="@@themePreviewFocus"
              >Focused field</span
            >
          </div>
          <span class="error" i18n="@@themePreviewError"
            >Error: enter an amount.</span
          >
        </div>
      </div>
    </figure>
  `,
})
export class ThemePreview {
  /** Colors keyed by custom property name. */
  readonly colors = input.required<ThemeValues>();
  /** Inherited colors used when an entry in `colors` is not valid. */
  readonly fallback = input.required<Readonly<ThemeValues>>();
  readonly siteName = input.required<string>();

  /** Only valid hex colors reach the style attribute. */
  protected readonly variables = computed(() => {
    const fallback = this.fallback();
    const colors = this.colors();
    const style: Record<string, string> = {};
    for (const name of Object.keys(fallback)) {
      const value = colors[name] ?? '';
      const inherited = fallback[name] ?? '';
      if (parseHexColor(value)) {
        style[name] = value;
      } else if (parseHexColor(inherited)) {
        style[name] = inherited;
      }
    }
    return style;
  });
}
