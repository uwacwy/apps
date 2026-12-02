import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
  resource,
  Signal,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  form,
  FormField,
  max,
  min,
  required,
  validate,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import {
  assessScanRisk,
  normalizeHexColor,
  QR_DEFAULTS,
  QR_MAX_MARGIN,
  QR_MIN_MARGIN,
  type QrEcc,
} from '@urls/shared';
import { FieldA11y } from '@uwacwy/ui/field-a11y';
import { FieldErrors } from '@uwacwy/ui/field-errors';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

import { URLS_HOST } from '../../integration';
import { UrlsApiClient } from '../../services/urls-api-client';

Chart.register([
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
]);

type Format = 'png' | 'svg';

interface QrDesign {
  bg: string;
  ecc: QrEcc;
  fg: string;
  format: Format;
  margin: null | number;
  scale: null | number;
}

/** Tracks a media query as a signal for the lifetime of the injector. */
function mediaQuery(query: string): Signal<boolean> {
  const win = inject(DOCUMENT).defaultView;
  const list = win?.matchMedia?.(query);
  const matches = signal(list?.matches ?? false);
  if (list) {
    const onChange = (event: MediaQueryListEvent) =>
      matches.set(event.matches);
    list.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() =>
      list.removeEventListener('change', onChange),
    );
  }
  return matches.asReadonly();
}

/** Adds alpha to `#rrggbb` tokens; other color syntaxes pass through. */
function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    return color;
  }
  const hex = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${color}${hex}`;
}

const asciiArrowRight = '→';
const asciiArrowLeft = '←';

import {
  AsyncAction,
  LabeledButtonGroup,
} from './labeled-action-group';

@Component({
  imports: [
    DatePipe,
    FieldA11y,
    FieldErrors,
    FormField,
    LabeledButtonGroup,
    RouterLink,
  ],
  selector: 'app-link-detail',
  styles: `
    .columns {
      align-items: start;
      display: grid;
      gap: var(--space-5);
      grid-template-columns: repeat(
        auto-fit,
        minmax(22rem, 1fr)
      );
    }
    .facts {
      margin: 0;
    }
    .chart {
      height: 18rem;
      position: relative;
    }
    .facts dt {
      font-weight: 700;
      margin-top: var(--space-3);
    }
    .facts dd {
      margin: 0;
    }
    .wrap {
      overflow-wrap: anywhere;
    }
    .copy-row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-3);
    }
    .copy-row > code,
    .copy-row > .field__control {
      flex: 1 1 14rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .designer {
      display: grid;
      gap: var(--space-4);
      grid-template-columns: repeat(
        auto-fit,
        minmax(13rem, 1fr)
      );
    }
    .preview img {
      background: #fff;
    }
    .warn {
      font-weight: 700;
    }
    .bars {
      border-collapse: collapse;
    }
    .bars th,
    .bars td {
      border-bottom: 1px solid var(--color-border);
      padding: var(--space-1) var(--space-3);
      text-align: start;
    }
    .visually-hidden {
      clip-path: inset(50%);
      height: 1px;
      overflow: hidden;
      position: absolute;
      width: 1px;
    }
    a[target='_blank'] {
      text-decoration: none;
    }
    a[target='_blank']:hover {
      text-decoration: underline;
    }
    a[target='_blank']::after {
      // padding-left: 0.25em;
      content: '↗';
    }

    .mb-0 {
      margin-bottom: 0;
    }
    .mb-1 {
      margin-bottom: var(--space-1);
    }

    .redirect-row {
      display: flex;
      gap: var(--space-2);
      justify-content: space-between;
    }
    .redirect-row__link {
      flex: 1;
    }

    .quick {
      display: flex;
      gap: var(--space-2);
      justify-content: space-between;
    }

    .link__notes {
      font-size: 120%;
    }
  `,
  template: `
    <div class="container stack page">
      <p>
        <a routerLink="/urls"
          >{{ Constants().asciiArrowLeft }} back to Links</a
        >
      </p>

      @if (link.error()) {
        <h1>Link not found</h1>
        <p role="alert">
          This link doesn't exist or you don't have access to it.
        </p>
      } @else if (link.hasValue()) {
        @let l = link.value();
        <h1 class="mb-1">{{ l.title || l.slug }}</h1>
        <section class="quick">
          <div class="quick__section">
            <span class="copy-row">
              <code>{{ shortUrl() }}</code>
              <a
                class="button button--small button--secondary"
                href="{{ shortUrl() }}"
                target="_blank"
              >
                Open
              </a>
            </span>
          </div>
          <div class="quick__section">
            @for (
              entry of Helpers.entries(quick());
              track $index
            ) {
              @let label = entry[0];
              @let actions = entry[1];
              <app-labeled-action-group
                label="{{ label }}"
                [actions]="actions"
              ></app-labeled-action-group>
            }
          </div>
        </section>

        @if (l.notes) {
          @let sep = Constants().text.newline;
          <div class="link__notes">
            @for (
              paragraph of l.notes.split(sep + sep);
              track $index
            ) {
              <p class="mb-1">{{ paragraph }}</p>
            }
          </div>
        }

        <div class="columns">
          <section aria-labelledby="details-h" class="stack">
            <h2 id="details-h">Details</h2>
            <dl class="facts">
              <dt>Destination</dt>
              <dd class="wrap">{{ l.targetUrl }}</dd>
              <dt>Status</dt>
              <dd>
                @if (l.disabled) {
                  Disabled
                } @else if (l.expiresAt) {
                  Expires {{ l.expiresAt | date: 'medium' }}
                } @else {
                  Active
                }
              </dd>
              <dt>Owner</dt>
              <dd>{{ l.ownerName ?? 'Unknown' }}</dd>
              <dt>Created</dt>
              <dd>{{ l.createdAt | date: 'medium' }}</dd>
            </dl>

            @if (l.editable) {
              <div class="button-row">
                <a class="button" routerLink="edit">Edit</a>
                @if (confirmingDelete()) {
                  <span role="alert"
                    >Delete this link permanently?</span
                  >
                  <button
                    class="button button--danger"
                    type="button"
                    (click)="remove(l.id)"
                  >
                    Yes, delete
                  </button>
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="confirmingDelete.set(false)"
                  >
                    Keep
                  </button>
                } @else {
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="confirmingDelete.set(true)"
                  >
                    Delete
                  </button>
                }
              </div>
            }
          </section>

          <section aria-labelledby="qr-h" class="stack">
            <h2 id="qr-h">Custom QR code</h2>
            <p>
              Generate and download/copy QR codes suitable for
              print and social media.
            </p>
            <div class="designer">
              <div class="stack">
                <div class="field">
                  <label class="field__label" for="fg"
                    >Foreground color</label
                  >
                  <app-field-errors
                    for="fg"
                    [field]="qrForm.fg"
                  />
                  <input
                    class="field__control field__control--short"
                    id="fg"
                    type="text"
                    [appFieldA11y]="qrForm.fg"
                    [formField]="qrForm.fg"
                  />
                  <input
                    aria-label="Foreground color picker"
                    type="color"
                    [formField]="qrForm.fg"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="bg">
                    Background color
                  </label>
                  <app-field-errors
                    for="bg"
                    [field]="qrForm.bg"
                  />
                  <input
                    class="field__control field__control--short"
                    id="bg"
                    type="text"
                    [appFieldA11y]="qrForm.bg"
                    [formField]="qrForm.bg"
                  />
                  <input
                    aria-label="Background color picker"
                    type="color"
                    [formField]="qrForm.bg"
                  />
                </div>
                <div class="button-row">
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="reset()"
                  >
                    Reset to black on white
                  </button>
                </div>
                <div class="field">
                  <label class="field__label" for="ecc">
                    Error correction
                  </label>
                  <select
                    class="field__control"
                    id="ecc"
                    [formField]="qrForm.ecc"
                  >
                    <option value="L">
                      Low (simplest code)
                    </option>
                    <option value="M">
                      Medium (recommended)
                    </option>
                    <option value="Q">Quartile</option>
                    <option value="H">
                      High (densest code)
                    </option>
                  </select>
                </div>
                <div class="field">
                  @let minMargin = Constants().qr.minMargin;
                  @let maxMargin = Constants().qr.maxMargin;
                  @let recommendedMargin =
                    Constants().qr.recommendedMargin;
                  <label class="field__label" for="qr-margin">
                    Margin
                  </label>
                  <p class="field__hint" id="qr-margin-hint">
                    Use {{ minMargin }} to
                    {{ maxMargin }} modules of blank space. Less
                    than {{ recommendedMargin }}
                    may make the code harder to scan.
                  </p>
                  <app-field-errors
                    for="qr-margin"
                    [field]="qrForm.margin"
                  />
                  <input
                    class="field__control field__control--short"
                    id="qr-margin"
                    step="1"
                    type="number"
                    [appFieldA11y]="qrForm.margin"
                    [formField]="qrForm.margin"
                    [hasHint]="true"
                  />
                  <div class="button-row">
                    <button
                      class="button button--secondary"
                      type="button"
                      (click)="setMargin(0)"
                    >
                      None
                    </button>
                    <button
                      class="button button--secondary"
                      type="button"
                      (click)="setMargin(recommendedMargin)"
                    >
                      Recommended
                    </button>
                  </div>
                </div>
                <div role="status">
                  @for (w of assessment().warnings; track w) {
                    <p class="warn">{{ w }}</p>
                  }
                  @if (assessment().risk === 'good') {
                    <p>
                      Contrast
                      {{ assessment().ratio?.toFixed(1) }}:1.
                      @if (margin() >= recommendedMargin) {
                        This should scan reliably.
                      }
                    </p>
                  }
                </div>
              </div>
              <div class="stack preview">
                <img
                  alt="QR code preview for {{ l.slug }}"
                  height="256"
                  width="256"
                  [src]="qrFile(l.slug, 'svg', false)"
                />
                <div class="button-row">
                  <a
                    class="button"
                    [download]="l.slug + '.qr.svg'"
                    [href]="qrFile(l.slug, 'svg', true)"
                  >
                    Download SVG
                  </a>
                  <a
                    class="button"
                    [download]="l.slug + '.qr.png'"
                    [href]="qrFile(l.slug, 'png', true)"
                  >
                    Download PNG
                  </a>
                </div>
                <div class="button-row">
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="copyImage('png')"
                  >
                    Copy image (PNG)
                  </button>
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="copyImage('svg')"
                  >
                    Copy image (SVG)
                  </button>
                </div>
              </div>
            </div>

            <div class="stack">
              <div class="field">
                <label class="field__label" for="format">
                  Link format
                </label>
                <select
                  class="field__control"
                  id="format"
                  [formField]="qrForm.format"
                >
                  <option value="svg">
                    SVG (sharp at any size)
                  </option>
                  <option value="png">PNG</option>
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="image-url">
                  Image address
                </label>
                <div class="copy-row">
                  <input
                    class="field__control"
                    id="image-url"
                    readonly
                    type="text"
                    [value]="imageUrl()"
                  />
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="copy(imageUrl())"
                  >
                    Copy
                  </button>
                </div>
              </div>
              <div class="field">
                <label class="field__label" for="image-tag">
                  HTML for another site
                </label>
                <div class="copy-row">
                  <textarea
                    class="field__control"
                    id="image-tag"
                    readonly
                    rows="3"
                    [value]="imageTag()"
                  ></textarea>
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="copy(imageTag())"
                  >
                    Copy
                  </button>
                </div>
              </div>
              <p role="status">{{ copied() }}</p>
            </div>
          </section>
        </div>

        <section aria-labelledby="stats-h" class="stack">
          <h2 id="stats-h">
            Visits, last {{ Constants().days }} days
          </h2>
          <div class="chart">
            <canvas
              #chart
              aria-label="Stacked bar chart of daily link clicks and QR scans. The same data is in the table below."
              role="img"
            ></canvas>
          </div>
          @if (stats.hasValue()) {
            <p>
              {{ stats.value().totals.link }} link clicks,
              {{ stats.value().totals.qr }} QR scans. Visitor
              details are never recorded.
            </p>
            <table class="bars">
              <caption class="visually-hidden">
                Daily visits, newest first
              </caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Clicks</th>
                  <th scope="col">Scans</th>
                </tr>
              </thead>
              <tbody>
                @for (d of daily(); track d.day) {
                  <tr>
                    <th scope="row">{{ d.day }}</th>
                    <td>{{ d.link }}</td>
                    <td>{{ d.qr }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else if (stats.error()) {
            <p role="alert">We couldn't load the statistics.</p>
          }
        </section>
      } @else {
        <p role="status">Loading…</p>
      }
    </div>
  `,
})
export class LinkDetail {
  readonly canvas =
    viewChild<ElementRef<HTMLCanvasElement>>('chart');

  readonly Constants = signal({
    asciiArrowLeft,
    asciiArrowRight,
    days: 30,
    qr: {
      maxMargin: QR_MAX_MARGIN,
      minMargin: QR_MIN_MARGIN,
      recommendedMargin: QR_DEFAULTS.margin,
    },
    text: {
      newline: '\n',
    },
  }).asReadonly();

  readonly Helpers = Object.freeze({
    copy: (text: string) => navigator.clipboard.writeText(text),
    entries: <
      R extends Record<string, unknown>,
      K extends keyof R,
      O extends R[K],
    >(
      r: R,
    ): [K, O][] => Object.entries(r) as [K, O][],
  });

  readonly id = input.required<string>();

  protected readonly link = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.#api.getLink(params),
  });

  readonly quick: Signal<
    Record<string, Record<string, AsyncAction>>
  > = computed(() => {
    const slug = this.link.value()?.slug;
    if (!slug) {
      return {};
    }
    const copyingStatuses = {
      busy: 'Copying',
      done: 'Copied',
      error: 'Error',
    };
    return {
      Copy: {
        'Short Link': ({ setLabel, waitAtLeast }) =>
          setLabel('Copying')
            .then(() =>
              waitAtLeast(500, () =>
                this.copy(
                  this.qrFile(slug, this.format(), false, true),
                ),
              ),
            )
            .then(() => setLabel('Copied')),

        // eslint-disable-next-line perfectionist/sort-objects
        'QR .svg': ({ statuses }) =>
          statuses(
            () => this.copyImage('svg'),
            copyingStatuses,
            200,
          ),

        // eslint-disable-next-line perfectionist/sort-objects
        'QR .png': ({ statuses }) =>
          statuses(
            () => this.copyImage('png'),
            copyingStatuses,
            200,
          ),
      },
    };
  });

  readonly #qrModel = signal<QrDesign>({
    bg: QR_DEFAULTS.bg,
    ecc: QR_DEFAULTS.ecc,
    fg: QR_DEFAULTS.fg,
    format: 'svg',
    margin: QR_DEFAULTS.margin,
    scale: QR_DEFAULTS.scale,
  });

  protected readonly assessment = computed(() => {
    const { bg, fg } = this.#qrModel();
    return assessScanRisk(fg, bg);
  });

  readonly #config = resource({
    loader: () => this.#host.loadConfig(),
  });
  protected readonly baseUrl = computed(() => {
    if (this.#config.hasValue()) {
      return this.#config.value().shortBaseUrl;
    }
    return '';
  });

  protected readonly confirmingDelete = signal(false);

  protected readonly copied = signal('');

  protected readonly stats = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) =>
      this.#api.getStats(params, this.Constants().days),
  });

  /** Newest first, and nothing from before the link existed. */
  protected readonly daily = computed(() => {
    if (!this.stats.hasValue() || !this.link.hasValue()) {
      return [];
    }
    const created = this.link.value().createdAt.slice(0, 10);
    return this.stats
      .value()
      .daily.filter((d) => d.day >= created)
      .reverse();
  });

  protected readonly format = computed(
    () => this.#qrModel().format,
  );

  /**
   * Hotlinkable image on the short host. Rendering an image is never
   * counted as a scan; only the `/qr/` redirect the code encodes is.
   */
  protected readonly imageUrl = computed(() =>
    this.link.hasValue()
      ? `${this.origin()}${this.qrFile(this.link.value().slug, this.format(), false, true)}`
      : '',
  );

  protected readonly imageTag = computed(() => {
    const link = this.link.hasValue()
      ? this.link.value()
      : undefined;
    return link && this.imageUrl()
      ? `<img src="${this.imageUrl()}" alt="QR code for ${link.title ?? link.slug}" width="256" height="256">`
      : '';
  });

  protected readonly qrForm = form(this.#qrModel, (path) => {
    for (const color of [path.fg, path.bg]) {
      validate(color, ({ value }) =>
        normalizeHexColor(value())
          ? undefined
          : {
              kind: 'hexColor',
              message:
                'Enter a hex color such as #000000. Images use the default until then.',
            },
      );
    }
    const marginMessage = `Enter a whole number from ${QR_MIN_MARGIN} to ${QR_MAX_MARGIN}. Images use the recommended margin until then.`;
    required(path.margin, { message: marginMessage });
    min(path.margin, QR_MIN_MARGIN, { message: marginMessage });
    max(path.margin, QR_MAX_MARGIN, { message: marginMessage });
    validate(path.margin, ({ value }) => {
      const margin = value();
      return margin === null || Number.isInteger(margin)
        ? undefined
        : { kind: 'integer', message: marginMessage };
    });
  });

  /** The margin images use; invalid entries fall back to the default. */
  protected readonly margin = computed(() =>
    this.qrForm.margin().valid()
      ? (this.#qrModel().margin ?? QR_DEFAULTS.margin)
      : QR_DEFAULTS.margin,
  );

  protected readonly shortUrl = computed(() =>
    this.link.hasValue()
      ? `${this.origin()}/${this.link.value().slug}`
      : '',
  );

  readonly #api = inject(UrlsApiClient);

  // Re-read theme tokens when the OS scheme flips.
  readonly #darkMode = mediaQuery(
    '(prefers-color-scheme: dark)',
  );

  readonly #document = inject(DOCUMENT);

  readonly #host = inject(URLS_HOST);

  readonly #reducedMotion = mediaQuery(
    '(prefers-reduced-motion: reduce)',
  );

  readonly #router = inject(Router);

  constructor() {
    this.#host.setPageTitle('Short link details');
    effect(() => {
      if (this.link.hasValue()) {
        const link = this.link.value();
        this.#host.setPageTitle(link.title ?? link.slug);
      }
    });

    effect((onCleanup) => {
      const el = this.canvas()?.nativeElement;
      const win = this.#document.defaultView;
      this.#darkMode();
      const animate = !this.#reducedMotion();

      if (!win || !el || !this.stats.hasValue()) {
        return;
      }
      const stats = this.stats.value();

      const s = win.getComputedStyle(el);
      const token = (name: string) =>
        s.getPropertyValue(name).trim();

      const theme = {
        border: token('--color-border'),
        clicks: token('--color-link'),
        family: token('--font-body'),
        scans: token('--color-danger'),
        surface: token('--color-surface'),
        text: token('--color-text'),
        textMuted: token('--color-text-muted'),
      };
      const font = { family: theme.family, size: 13 };

      const chart = new Chart(el, {
        data: {
          datasets: [
            {
              backgroundColor: theme.clicks,
              data: stats.daily.map((day) => day.link),
              label: 'Clicks',
            },
            {
              backgroundColor: theme.scans,
              data: stats.daily.map((day) => day.qr),
              label: 'Scans',
            },
          ].map((dataset) => ({
            ...dataset,
            // A surface-colored edge separates the stacked segments.
            borderColor: theme.surface,
            borderSkipped: false,
            borderWidth: { top: 1 },
            hoverBackgroundColor: dataset.backgroundColor,
            maxBarThickness: 32,
          })),
          labels: stats.daily.map((day) => day.day),
        },
        options: {
          animation: animate ? undefined : false,
          color: theme.text,
          font,
          interaction: { intersect: false, mode: 'index' },
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: {
                boxHeight: 12,
                boxWidth: 12,
                color: theme.text,
                font,
              },
              position: 'bottom',
            },
            tooltip: {
              backgroundColor: theme.surface,
              bodyColor: theme.text,
              bodyFont: font,
              borderColor: theme.border,
              borderWidth: 1,
              boxPadding: 4,
              callbacks: {
                footer: (items) =>
                  `Total: ${items.reduce((sum, item) => sum + (item.parsed.y ?? 0), 0)}`,
              },
              footerColor: theme.text,
              footerFont: { ...font, weight: 'bold' },
              padding: 10,
              titleColor: theme.text,
              titleFont: { ...font, weight: 'bold' },
              usePointStyle: true,
            },
          },
          responsive: true,
          scales: {
            x: {
              border: { color: theme.border },
              grid: { display: false },
              stacked: true,
              ticks: {
                autoSkipPadding: 12,
                color: theme.textMuted,
                font,
                maxRotation: 0,
              },
            },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: withAlpha(theme.border, 0.25) },
              stacked: true,
              suggestedMax: 5,
              ticks: {
                color: theme.textMuted,
                font,
                precision: 0,
              },
            },
          },
        },
        type: 'bar',
      });

      onCleanup(() => chart.destroy());
    });
  }

  protected async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.announce('Copied to the clipboard.');
  }

  /**
   * Puts the image itself on the clipboard so it can be pasted into
   * slides and documents. Browsers only accept PNG for image pastes;
   * SVG is copied as its markup text.
   */
  protected async copyImage(
    format: Format = 'png',
  ): Promise<void> {
    if (!this.link.hasValue()) {
      return;
    }
    try {
      const response = await fetch(
        this.qrFile(this.link.value().slug, format, false),
      );
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      if (format === 'svg') {
        await navigator.clipboard.writeText(
          await response.text(),
        );
        this.announce('SVG markup copied to the clipboard.');
        return;
      }
      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': await response.blob(),
        }),
      ]);
      this.announce(
        'Image copied. Paste it into your document.',
      );
    } catch {
      this.announce(
        'Your browser blocked copying the image. Download it instead.',
      );
    }
  }

  protected qrFile(
    slug: string,
    format: Format,
    download: boolean,
    publicHost = false,
  ): string {
    const params = new URLSearchParams();
    const design = this.#qrModel();
    const fg = normalizeHexColor(design.fg);
    const bg = normalizeHexColor(design.bg);
    if (fg && fg !== QR_DEFAULTS.fg) {
      params.set('fg', fg);
    }
    if (bg && bg !== QR_DEFAULTS.bg) {
      params.set('bg', bg);
    }
    if (design.ecc !== QR_DEFAULTS.ecc) {
      params.set('ecc', design.ecc);
    }
    const margin = this.margin();
    if (margin !== QR_DEFAULTS.margin) {
      params.set('margin', String(margin));
    }
    if (download) {
      params.set('dl', '1');
    }
    const query = params.size ? `?${params}` : '';
    const prefix = publicHost ? '' : '/api/qr';
    return `${prefix}/${encodeURIComponent(slug)}.qr.${format}${query}`;
  }

  protected remove(id: number): void {
    this.#api.deleteLink(id).subscribe(() => {
      void this.#router.navigate(['/urls']);
    });
  }

  protected reset(): void {
    this.#qrModel.update((design) => ({
      ...design,
      bg: QR_DEFAULTS.bg,
      ecc: QR_DEFAULTS.ecc,
      fg: QR_DEFAULTS.fg,
    }));
  }

  protected setMargin(margin: number): void {
    this.qrForm.margin().value.set(margin);
  }

  private announce(message: string): void {
    this.copied.set(message);
    setTimeout(() => {
      this.copied.set('');
    }, 4000);
  }

  private origin(): string {
    return this.baseUrl().replace(/\/+$/, '');
  }
}
