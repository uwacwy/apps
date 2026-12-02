import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  assessScanRisk,
  normalizeHexColor,
  QR_DEFAULTS,
} from '@tools/shared/qr';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../../api/api-client';
import { pageTitle } from '../../page-title';

type Format = 'png' | 'svg';

@Component({
  imports: [DatePipe, RouterLink],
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
  `,
  template: `
    <div class="container stack page">
      @if (link.error()) {
        <h1>Link not found</h1>
        <p role="alert">
          This link doesn't exist or you don't have access to it.
        </p>
        <p><a routerLink="/urls">Back to short links</a></p>
      } @else if (link.hasValue()) {
        @let l = link.value();
        <h1>{{ l.title || l.slug }}</h1>
        <p><a routerLink="/urls">All short links</a></p>

        <div class="columns">
          <section aria-labelledby="details-h" class="stack">
            <h2 id="details-h">Details</h2>
            <dl class="facts">
              <dt>Short link</dt>
              <dd class="copy-row">
                <code>{{ shortUrl() }}</code>
                <button
                  class="button button--secondary"
                  type="button"
                  (click)="copy(shortUrl())"
                >
                  Copy
                </button>
              </dd>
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
              @if (l.notes) {
                <dt>Notes</dt>
                <dd class="wrap">{{ l.notes }}</dd>
              }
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
            <h2 id="qr-h">QR code</h2>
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
                  <input
                    class="field__control field__control--short"
                    id="fg"
                    type="text"
                    [value]="fg()"
                    (input)="fg.set($any($event.target).value)"
                  />
                  <input
                    type="color"
                    [value]="fg()"
                    (input)="fg.set($any($event.target).value)"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="bg">
                    Background color
                  </label>
                  <input
                    class="field__control field__control--short"
                    id="bg"
                    type="text"
                    [value]="bg()"
                    (input)="bg.set($any($event.target).value)"
                  />
                  <input
                    type="color"
                    [value]="bg()"
                    (input)="bg.set($any($event.target).value)"
                  />
                </div>
                <div class="field">
                  <label class="field__label" for="ecc">
                    Error correction
                  </label>
                  <select
                    class="field__control"
                    id="ecc"
                    [value]="ecc()"
                    (change)="ecc.set($any($event.target).value)"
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
                <div role="status">
                  @for (w of assessment().warnings; track w) {
                    <p class="warn">{{ w }}</p>
                  }
                  @if (assessment().risk === 'good') {
                    <p>
                      Contrast
                      {{ assessment().ratio?.toFixed(1) }}:1.
                      This should scan reliably.
                    </p>
                  }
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
                  [value]="format()"
                  (change)="
                    format.set($any($event.target).value)
                  "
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
          <h2 id="stats-h">Visits, last {{ days }} days</h2>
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
  readonly id = input.required<string>();
  protected readonly bg = signal<string>(QR_DEFAULTS.bg);
  protected readonly fg = signal<string>(QR_DEFAULTS.fg);
  protected readonly assessment = computed(() =>
    assessScanRisk(this.fg(), this.bg()),
  );
  protected readonly baseUrl = resource({
    loader: async () =>
      (await firstValueFrom(this.api.getAuthConfig()))
        .shortBaseUrl,
  });
  protected readonly confirmingDelete = signal(false);
  protected readonly copied = signal('');
  protected readonly link = resource({
    loader: ({ params }) =>
      firstValueFrom(this.api.getLink(params)),
    params: () => Number(this.id()),
  });
  protected readonly stats = resource({
    loader: ({ params }) =>
      firstValueFrom(this.api.getStats(params, this.days)),
    params: () => Number(this.id()),
  });
  /** Newest first, and nothing from before the link existed. */
  protected readonly daily = computed(() => {
    if (!this.stats.hasValue() || !this.link.hasValue())
      return [];
    const created = this.link.value().createdAt.slice(0, 10);
    return this.stats
      .value()
      .daily.filter((d) => d.day >= created)
      .reverse();
  });

  protected readonly days = 30;

  protected readonly ecc = signal<string>(QR_DEFAULTS.ecc);

  protected readonly format = signal<Format>('svg');

  /**
   * Hotlinkable image on the short host. Rendering an image is never
   * counted as a scan; only the `/qr/` redirect the code encodes is.
   */
  protected readonly imageUrl = computed(() =>
    this.link.hasValue() && this.baseUrl.hasValue()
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

  protected readonly shortUrl = computed(() =>
    this.link.hasValue() && this.baseUrl.hasValue()
      ? `${this.origin()}/${this.link.value().slug}`
      : '',
  );

  private readonly api = inject(ApiClient);

  private readonly router = inject(Router);

  constructor() {
    pageTitle('Short link details');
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
  protected async copyImage(format: Format): Promise<void> {
    if (!this.link.hasValue()) return;
    try {
      const response = await fetch(
        this.qrFile(this.link.value().slug, format, false),
      );
      if (!response.ok) throw new Error(String(response.status));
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
    const fg = normalizeHexColor(this.fg());
    const bg = normalizeHexColor(this.bg());
    if (fg && fg !== QR_DEFAULTS.fg) params.set('fg', fg);
    if (bg && bg !== QR_DEFAULTS.bg) params.set('bg', bg);
    if (this.ecc() !== QR_DEFAULTS.ecc)
      params.set('ecc', this.ecc());
    if (download) params.set('dl', '1');
    const query = params.size ? `?${params}` : '';
    const prefix = publicHost ? '' : '/api/qr';
    return `${prefix}/${encodeURIComponent(slug)}.qr.${format}${query}`;
  }

  protected remove(id: number): void {
    this.api.deleteLink(id).subscribe(() => {
      void this.router.navigate(['/urls']);
    });
  }

  protected reset(): void {
    this.fg.set(QR_DEFAULTS.fg);
    this.bg.set(QR_DEFAULTS.bg);
    this.ecc.set(QR_DEFAULTS.ecc);
  }

  private announce(message: string): void {
    this.copied.set(message);
    setTimeout(() => {
      this.copied.set('');
    }, 4000);
  }

  private origin(): string {
    return (this.baseUrl.value() ?? '').replace(/\/+$/, '');
  }
}
