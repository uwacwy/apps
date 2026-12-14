import {
  Component,
  computed,
  DOCUMENT,
  inject,
  input,
} from '@angular/core';
import { FormField } from '@angular/forms/signals';
import {
  assessScanRisk,
  QR_DEFAULTS,
  QR_MAX_MARGIN,
  QR_MAX_SCALE,
  QR_MIN_MARGIN,
  QR_MIN_SCALE,
} from '@urls/shared';
import { FieldA11y } from '@uwacwy/ui/field-a11y';
import { FieldErrors } from '@uwacwy/ui/field-errors';

import type { QrFormat } from '../../shared/qr-design';

import {
  type AsyncAction,
  LabeledButtonGroup,
} from '../../shared/labeled-action-group/labeled-action-group';
import { QrClipboard } from '../../shared/qr-clipboard';
import { QrDesignState } from '../qr-design-state';

const copying = { busy: 'Copying', done: 'Copied' };
const downloading = { busy: 'Downloading', done: 'Downloaded' };

/** Designs a link's QR code and offers it as files, a URL and HTML. */
@Component({
  imports: [
    FieldA11y,
    FieldErrors,
    FormField,
    LabeledButtonGroup,
  ],
  selector: 'app-qr-designer',
  styles: `
    :host {
      align-items: start;
      display: grid;
      gap: var(--space-4) var(--space-5);
      grid-template-columns: minmax(0, 1fr);
    }
    @media (min-width: 48rem) {
      :host {
        grid-template-columns: minmax(0, 1fr) minmax(0, 3fr);
      }
    }
    .designer__sections {
      display: grid;
      gap: var(--space-5);
    }
    .designer__section > h3 {
      margin-block: 0 var(--space-3);
    }
    .designer__section .field {
      margin-block: 0 var(--space-3);
    }
    .field-row {
      display: grid;
      gap: var(--space-3) var(--space-4);
      grid-template-columns: repeat(
        auto-fit,
        minmax(14rem, 1fr)
      );
    }
    .presets {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-block-start: var(--space-2);
    }
    .inline-control {
      align-items: center;
      display: flex;
      gap: var(--space-2);
    }
    .inline-control > .field__control {
      flex: 1 1 auto;
      min-width: 0;
    }
    .field__control--number {
      max-inline-size: 8rem;
    }
    .inline-control input[type='color'] {
      block-size: 44px;
      flex: none;
      inline-size: 44px;
      padding: 2px;
    }
    .qr-preview {
      display: grid;
      gap: var(--space-3);
      justify-items: center;
    }
    @media (min-width: 48rem) {
      .qr-preview {
        inset-block-start: var(--space-4);
        position: sticky;
      }
    }
    .qr-preview img {
      background: #fff;
      border-radius: var(--radius);
      height: auto;
      max-width: 100%;
    }
    .embed {
      min-height: 7rem;
    }
    .advanced > summary {
      cursor: pointer;
      font-weight: 700;
      margin-block-end: var(--space-2);
      min-height: 24px;
    }
    .muted {
      color: var(--color-text-muted);
    }
    .warn {
      font-weight: 700;
    }
    summary h3 {
      display: inline-block;
      margin: 0;
    }
    .field-row > .field {
      margin-bottom: 0;
    }
  `,
  template: `
    <div #previewCol class="qr-preview">
      <img
        alt="QR code preview for {{ slug() }}"
        [height]="previewCol.clientWidth"
        [src]="qr.path(slug(), 'svg')"
        [width]="previewCol.clientWidth"
      />
      @for (group of fileActions(); track group[0]) {
        <app-labeled-action-group
          [actions]="group[1]"
          [label]="group[0]"
        />
      }
      <p role="status">{{ clipboard.message() }}</p>
    </div>

    <div class="designer__sections">
      <section class="designer__section">
        <h3>Colors</h3>
        <div class="field-row">
          <div class="field">
            <label class="field__label" for="fg"
              >Foreground color</label
            >
            <app-field-errors for="fg" [field]="qr.form.fg" />
            <div class="inline-control">
              <input
                class="field__control"
                id="fg"
                type="text"
                [appFieldA11y]="qr.form.fg"
                [formField]="qr.form.fg"
              />
              <input
                aria-label="Foreground color picker"
                type="color"
                [formField]="qr.form.fg"
              />
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="bg"
              >Background color</label
            >
            <app-field-errors for="bg" [field]="qr.form.bg" />
            <div class="inline-control">
              <input
                class="field__control"
                id="bg"
                type="text"
                [appFieldA11y]="qr.form.bg"
                [formField]="qr.form.bg"
              />
              <input
                aria-label="Background color picker"
                type="color"
                [formField]="qr.form.bg"
              />
            </div>
          </div>
        </div>
        <div role="status">
          @for (w of assessment().warnings; track w) {
            <p class="warn">{{ w }}</p>
          }
          @if (assessment().risk === 'good') {
            <p class="muted">
              Contrast {{ assessment().ratio?.toFixed(1) }}:1.
              @if (
                qr.options().margin >= limits.recommendedMargin
              ) {
                This should scan reliably.
              }
            </p>
          }
        </div>
        <div class="presets">
          <button
            class="button button--small button--secondary"
            type="button"
            (click)="qr.resetColors()"
          >
            Reset to black on white
          </button>
        </div>
      </section>

      <section class="designer__section">
        <details class="advanced">
          <summary><h3>Advanced options</h3></summary>
          <div class="field">
            <label class="field__label" for="ecc"
              >Error correction</label
            >
            <select
              class="field__control"
              id="ecc"
              [formField]="qr.form.ecc"
            >
              <option value="L">Low (simplest code)</option>
              <option value="M">Medium (recommended)</option>
              <option value="Q">Quartile</option>
              <option value="H">High (densest code)</option>
            </select>
          </div>
          <div class="field">
            <label class="field__label" for="qr-margin"
              >Margin</label
            >
            <app-field-errors
              for="qr-margin"
              [field]="qr.form.margin"
            />
            <input
              class="field__control field__control--number"
              id="qr-margin"
              step="1"
              type="number"
              [appFieldA11y]="qr.form.margin"
              [formField]="qr.form.margin"
              [hasHint]="true"
            />
            <p class="field__hint" id="qr-margin-hint">
              Use {{ limits.minMargin }} to
              {{ limits.maxMargin }} modules of blank space. Less
              than {{ limits.recommendedMargin }} may make the
              code harder to scan.
            </p>
            <div class="presets">
              <button
                class="button button--small button--secondary"
                type="button"
                (click)="qr.setMargin(0)"
              >
                None
              </button>
              <button
                class="button button--small button--secondary"
                type="button"
                (click)="qr.setMargin(limits.recommendedMargin)"
              >
                Recommended
              </button>
            </div>
          </div>
          <div class="field">
            <label class="field__label" for="qr-scale">
              Scale
              <span class="field__optional">(optional)</span>
            </label>
            <app-field-errors
              for="qr-scale"
              [field]="qr.form.scale"
            />
            <input
              class="field__control field__control--number"
              id="qr-scale"
              step="1"
              type="number"
              [appFieldA11y]="qr.form.scale"
              [formField]="qr.form.scale"
              [hasHint]="true"
            />
            <p class="field__hint" id="qr-scale-hint">
              Pixels per module, from {{ limits.minScale }} to
              {{ limits.maxScale }}. Leave blank to fit a
              {{ limits.size }}&nbsp;px image.
            </p>
          </div>
        </details>
      </section>

      <section class="designer__section">
        <h3>Embed</h3>
        <div class="field">
          <label class="field__label" for="format"
            >Link format</label
          >
          <select
            class="field__control"
            id="format"
            [formField]="qr.form.format"
          >
            <option value="svg">SVG (sharp at any size)</option>
            <option value="png">PNG</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="image-url"
            >Image address</label
          >
          <input
            class="field__control"
            id="image-url"
            readonly
            type="text"
            [value]="imageUrl()"
          />
          <div class="presets">
            <button
              class="button button--small button--secondary"
              type="button"
              (click)="clipboard.copyText(imageUrl())"
            >
              Copy address
            </button>
          </div>
        </div>
        <div class="field">
          <label class="field__label" for="image-tag">
            HTML for another site
          </label>
          <textarea
            class="field__control embed"
            id="image-tag"
            readonly
            rows="4"
            [value]="imageTag()"
          ></textarea>
          <div class="presets">
            <button
              class="button button--small button--secondary"
              type="button"
              (click)="clipboard.copyText(imageTag())"
            >
              Copy HTML
            </button>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class QrDesigner {
  /** Short-host origin without a trailing slash. */
  readonly origin = input.required<string>();
  readonly slug = input.required<string>();
  readonly title = input<null | string>(null);

  protected readonly qr = inject(QrDesignState);
  protected readonly assessment = computed(() => {
    const { bg, fg } = this.qr.options();
    return assessScanRisk(fg, bg);
  });

  protected readonly clipboard = inject(QrClipboard);

  protected readonly fileActions = computed(() =>
    (['png', 'svg'] as const).map(
      (format): [string, Record<string, AsyncAction>] => [
        format.toUpperCase(),
        {
          Copy: ({ statuses }) =>
            statuses(() => this.copyImage(format), copying, 200),
          Download: ({ statuses }) =>
            statuses(
              () => this.download(format),
              downloading,
              200,
            ),
        },
      ],
    ),
  );

  /**
   * Hotlinkable image on the short host. Rendering an image is never
   * counted as a scan; only the `/qr/` redirect the code encodes is.
   */
  protected readonly imageUrl = computed(
    () =>
      `${this.origin()}${this.qr.path(this.slug(), this.qr.format(), { publicHost: true })}`,
  );

  readonly #document = inject(DOCUMENT);

  protected readonly imageTag = computed(() => {
    const img = this.#document.createElement('img');
    img.src = this.imageUrl();
    img.alt = `QR code for ${this.title() ?? this.slug()}`;
    img.width = 256;
    img.height = 256;
    return img.outerHTML;
  });

  protected readonly limits = {
    maxMargin: QR_MAX_MARGIN,
    maxScale: QR_MAX_SCALE,
    minMargin: QR_MIN_MARGIN,
    minScale: QR_MIN_SCALE,
    recommendedMargin: QR_DEFAULTS.margin,
    size: QR_DEFAULTS.size,
  };

  private copyImage(format: QrFormat): Promise<void> {
    return this.clipboard.copyImage(
      this.qr.path(this.slug(), format),
      format,
    );
  }

  private download(format: QrFormat): void {
    this.clipboard.download(
      this.qr.path(this.slug(), format, { download: true }),
      `${this.slug()}.qr.${format}`,
    );
  }
}
