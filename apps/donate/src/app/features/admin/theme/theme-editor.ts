import {
  afterNextRender,
  Component,
  computed,
  type ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  AA_NORMAL_TEXT,
  contrastRatio,
  DEFAULT_THEME,
  parseHexColor,
  REQUIRED_CONTRAST_PAIRS,
} from '@donate/shared/theme';

import { apiErrorMessage } from '../../../api/api-error';
import { ConfirmButton } from '../../../ui/confirm-button';
import { ColorEditor } from './color-editor';
import {
  buildThemeCss,
  parseThemeCss,
  type ThemeValues,
} from './theme-css';
import { ThemePreview } from './theme-preview';

export const TOKEN_LABELS: Readonly<Record<string, string>> = {
  '--color-accent': $localize`:@@themeAccent:Accent`,
  '--color-accent-strong': $localize`:@@themeAccentStrong:Accent (hover)`,
  '--color-border': $localize`:@@themeBorder:Borders`,
  '--color-danger': $localize`:@@themeDanger:Danger`,
  '--color-danger-strong': $localize`:@@themeDangerStrong:Danger (hover)`,
  '--color-focus': $localize`:@@themeFocus:Focus outline`,
  '--color-link': $localize`:@@themeLink:Links`,
  '--color-on-accent': $localize`:@@themeOnAccent:Text on accent`,
  '--color-on-danger': $localize`:@@themeOnDanger:Text on danger`,
  '--color-on-primary': $localize`:@@themeOnPrimary:Text on primary`,
  '--color-on-surface-alt': $localize`:@@themeOnSurfaceAlt:Text on alternate`,
  '--color-primary': $localize`:@@themePrimary:Primary`,
  '--color-primary-strong': $localize`:@@themePrimaryStrong:Primary (hover)`,
  '--color-surface': $localize`:@@themeSurface:Background`,
  '--color-surface-alt': $localize`:@@themeSurfaceAlt:Alternate background`,
  '--color-text': $localize`:@@themeText:Text`,
  '--color-text-muted': $localize`:@@themeTextMuted:Secondary text`,
};

const TOKENS = Object.keys(DEFAULT_THEME);

type ButtonRow = 'background' | 'hover' | 'text';

const BUTTON_ROWS: readonly { id: ButtonRow; label: string }[] =
  [
    {
      id: 'background',
      label: $localize`:@@themeButtonBackground:Background`,
    },
    { id: 'text', label: $localize`:@@themeButtonText:Text` },
    {
      id: 'hover',
      label: $localize`:@@themeButtonHover:Background (hover)`,
    },
  ];

const BUTTON_COLUMNS: readonly {
  id: string;
  label: string;
  tokens: Readonly<Record<ButtonRow, string>>;
}[] = [
  {
    id: 'primary',
    label: $localize`:@@themeButtonPrimary:Primary`,
    tokens: {
      background: '--color-primary',
      hover: '--color-primary-strong',
      text: '--color-on-primary',
    },
  },
  {
    id: 'danger',
    label: $localize`:@@themeButtonDanger:Danger`,
    tokens: {
      background: '--color-danger',
      hover: '--color-danger-strong',
      text: '--color-on-danger',
    },
  },
  {
    id: 'accent',
    label: $localize`:@@themeButtonAccent:Accent`,
    tokens: {
      background: '--color-accent',
      hover: '--color-accent-strong',
      text: '--color-on-accent',
    },
  },
];

/** Non-button tokens, grouped so related colors sit together. */
const GROUPS: readonly {
  id: string;
  legend: string;
  tokens: readonly string[];
}[] = [
  {
    id: 'page',
    legend: $localize`:@@themeGroupPage:Page`,
    tokens: [
      '--color-surface',
      '--color-text',
      '--color-text-muted',
      '--color-link',
      '--color-border',
      '--color-focus',
    ],
  },
  {
    id: 'alternate',
    legend: $localize`:@@themeGroupAlternate:Alternate background`,
    tokens: ['--color-surface-alt', '--color-on-surface-alt'],
  },
];

/** Saves the stylesheet, or removes it when `css` is null. */
export type PersistTheme = (css: null | string) => Promise<void>;

/**
 * Color token editor with live preview and contrast checks. Colors
 * equal to `base` (what is inherited without an override) are left
 * out of the saved stylesheet.
 */
@Component({
  imports: [ColorEditor, ConfirmButton, ThemePreview],
  selector: 'app-theme-editor',
  styles: `
    .layout {
      display: grid;
      gap: var(--space-4);
    }

    @media (min-width: 60rem) {
      .layout {
        align-items: start;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      }

      app-theme-preview {
        position: sticky;
        top: var(--space-3);
      }
    }

    fieldset {
      display: grid;
      gap: var(--space-3);
      grid-template-columns: repeat(
        auto-fill,
        minmax(10rem, 1fr)
      );
    }

    legend {
      font-size: 1.25rem;
      font-weight: 700;
      grid-column: 1 / -1;
      margin-block-end: var(--space-2);
    }

    .table-scroll {
      overflow-x: auto;
    }

    .button-table {
      caption {
        font-size: 1.25rem;
        font-weight: 700;
        text-align: start;
      }

      th,
      td {
        vertical-align: top;
      }
    }

    .sample {
      border: 1px solid var(--color-border);
      padding: 0.25rem 0.5rem;
    }
  `,
  template: `
    @if (errorMessage(); as message) {
      <div
        class="error-summary"
        role="alert"
        tabindex="-1"
        #summary
      >
        <h2 i18n="@@themeEditorErrorHeading">
          There is a problem
        </h2>
        <p>{{ message }}</p>
      </div>
    }
    <form class="stack" novalidate (submit)="save($event)">
      <div class="layout">
        <div class="stack">
          @for (group of groups; track group.id) {
            <fieldset>
              <legend>{{ group.legend }}</legend>
              @for (token of group.tokens; track token) {
                <app-color-editor
                  [defaultValue]="base()[token] ?? ''"
                  [inputId]="idFor(token)"
                  [label]="labels[token] ?? token"
                  [value]="colors()[token] ?? ''"
                  (valueChange)="setColor(token, $event)"
                />
              }
            </fieldset>
          }
          <div
            class="table-scroll"
            role="region"
            tabindex="0"
            aria-labelledby="theme-buttons-caption"
          >
            <table class="data-table button-table">
              <caption
                id="theme-buttons-caption"
                i18n="@@themeEditorButtonsCaption"
              >
                Buttons
              </caption>
              <thead>
                <tr>
                  <td></td>
                  @for (
                    column of buttonColumns;
                    track column.id
                  ) {
                    <th scope="col">{{ column.label }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of buttonRows; track row.id) {
                  <tr>
                    <th scope="row">{{ row.label }}</th>
                    @for (
                      column of buttonColumns;
                      track column.id
                    ) {
                      @let token = column.tokens[row.id];
                      <td>
                        <app-color-editor
                          [defaultValue]="base()[token] ?? ''"
                          [hideLabel]="true"
                          [inputId]="idFor(token)"
                          [label]="labels[token] ?? token"
                          [value]="colors()[token] ?? ''"
                          (valueChange)="setColor(token, $event)"
                        />
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
        <app-theme-preview
          [colors]="colors()"
          [fallback]="base()"
          [siteName]="siteName()"
        />
      </div>

      <table class="data-table">
        <caption i18n="@@themeEditorContrastCaption">
          Contrast checks (minimum 4.5:1)
        </caption>
        <thead>
          <tr>
            <th scope="col" i18n="@@themeEditorContrastPair">
              Combination
            </th>
            <th scope="col" i18n="@@themeEditorContrastSample">
              Sample
            </th>
            <th scope="col" i18n="@@themeEditorContrastRatio">
              Ratio
            </th>
            <th scope="col" i18n="@@themeEditorContrastResult">
              Result
            </th>
          </tr>
        </thead>
        <tbody>
          @for (check of checks(); track check.key) {
            <tr>
              <th scope="row">
                {{ check.foreground }} /
                {{ check.background }}
              </th>
              <td>
                <span
                  aria-hidden="true"
                  class="sample"
                  [style.background-color]="check.bg"
                  [style.color]="check.fg"
                  >Aa</span
                >
              </td>
              <td>{{ check.ratio }}</td>
              <td>
                @if (check.pass) {
                  <span i18n="@@themeEditorPass">✓ Passes</span>
                } @else {
                  <strong
                    class="field__error"
                    i18n="@@themeEditorFail"
                    >✗ Fails</strong
                  >
                }
              </td>
            </tr>
          }
        </tbody>
      </table>

      <div class="actions">
        <button
          class="button"
          type="submit"
          [disabled]="saving()"
          i18n="@@themeEditorSave"
        >
          Save colors
        </button>
      </div>
    </form>
    <app-confirm-button
      confirmLabel="Reset colors"
      i18n-confirmLabel="@@themeEditorResetConfirm"
      title="Reset to the default colors?"
      i18n-title="@@themeEditorResetTitle"
      [danger]="true"
      [message]="resetMessage()"
      (confirmed)="reset()"
      i18n="@@themeEditorReset"
      >Reset to defaults</app-confirm-button
    >
    <p class="status-message" role="status">{{ status() }}</p>
  `,
})
export class ThemeEditor {
  /** Colors in effect when this stylesheet overrides nothing. */
  readonly base = input.required<Readonly<ThemeValues>>();
  /** The stored stylesheet, or null when there is none. */
  readonly css = input.required<null | string>();
  readonly persist = input.required<PersistTheme>();
  readonly resetMessage = input.required<string>();
  /** Shown in the preview's header bar. */
  readonly siteName = input.required<string>();

  protected readonly buttonColumns = BUTTON_COLUMNS;
  protected readonly buttonRows = BUTTON_ROWS;
  private readonly parsed = computed(() =>
    parseThemeCss(this.css()),
  );
  protected readonly colors = linkedSignal<ThemeValues>(() => {
    const parsed = this.parsed();
    const base = this.base();
    return Object.fromEntries(
      TOKENS.map((t) => [t, parsed[t] ?? base[t] ?? '']),
    );
  });
  protected readonly checks = computed(() =>
    REQUIRED_CONTRAST_PAIRS.map(([fgToken, bgToken]) => {
      const fg = this.colors()[fgToken] ?? '';
      const bg = this.colors()[bgToken] ?? '';
      const ratio = contrastRatio(fg, bg);
      return {
        background: TOKEN_LABELS[bgToken] ?? bgToken,
        bg,
        fg,
        foreground: TOKEN_LABELS[fgToken] ?? fgToken,
        key: `${fgToken}|${bgToken}`,
        pass: ratio !== null && ratio >= AA_NORMAL_TEXT,
        ratio: ratio === null ? '—' : `${ratio.toFixed(2)}:1`,
      };
    }),
  );
  protected readonly errorMessage = signal<null | string>(null);
  protected readonly groups = GROUPS;
  protected readonly idFor = idFor;
  protected readonly invalid = computed(
    () =>
      new Set(
        TOKENS.filter(
          (t) => !parseHexColor(this.colors()[t] ?? ''),
        ),
      ),
  );
  protected readonly labels = TOKEN_LABELS;
  protected readonly saving = signal(false);
  protected readonly status = signal('');
  /** Non-color custom properties are preserved untouched. */
  private readonly extra = computed(() =>
    Object.fromEntries(
      Object.entries(this.parsed()).filter(
        ([name]) => !(name in DEFAULT_THEME),
      ),
    ),
  );
  private readonly injector = inject(Injector);
  private readonly summary =
    viewChild<ElementRef<HTMLElement>>('summary');

  protected async reset(): Promise<void> {
    this.status.set('');
    this.errorMessage.set(null);
    try {
      await this.persist()(null);
      this.status.set(
        $localize`:@@themeEditorResetDone:Colors reset to the defaults.`,
      );
    } catch (error: unknown) {
      this.status.set(apiErrorMessage(error));
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.status.set('');
    const problem = this.validationProblem();
    if (problem) {
      this.showError(problem);
      return;
    }
    this.errorMessage.set(null);
    const css = buildThemeCss(
      this.colors(),
      this.extra(),
      this.base(),
    );
    this.saving.set(true);
    try {
      await this.persist()(css);
      this.status.set(
        $localize`:@@themeEditorSaved:Colors saved.`,
      );
    } catch (error: unknown) {
      this.showError(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected setColor(token: string, value: string): void {
    this.colors.update((colors) => ({
      ...colors,
      [token]: value,
    }));
  }

  private showError(message: string): void {
    this.errorMessage.set(message);
    afterNextRender(
      () => {
        this.summary()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  private validationProblem(): null | string {
    if (this.invalid().size) {
      return $localize`:@@themeEditorInvalidSummary:Some colors are not valid hex values. Fix the highlighted fields.`;
    }
    if (this.checks().some((check) => !check.pass)) {
      return $localize`:@@themeEditorContrastSummary:Some color combinations don't have enough contrast. Check the table below.`;
    }
    return null;
  }
}

function idFor(token: string): string {
  return `theme${token}`;
}
