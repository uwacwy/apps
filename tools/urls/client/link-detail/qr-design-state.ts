import { computed, Injectable, signal } from '@angular/core';
import {
  form,
  max,
  min,
  required,
  validate,
} from '@angular/forms/signals';
import {
  normalizeHexColor,
  QR_DEFAULTS,
  QR_MAX_MARGIN,
  QR_MAX_SCALE,
  QR_MIN_MARGIN,
  QR_MIN_SCALE,
} from '@urls/shared';

import {
  INITIAL_QR_DESIGN,
  type QrDesign,
  type QrFormat,
  qrImagePath,
  type QrRenderOptions,
} from '../shared/qr-design';

// metadata to build the form UI
// goal: keep presentation, validation, etc all in one place
// extract as needed
// const f = [
//   {
//     expandable: false, // always open
//     fields: {
//       bg: { type: 'color' },
//       fg: { type: 'color' },
//     },
//     // optional help text for the group, shown below the input, muted.
//     help: 'Set background and foreground colors',

//     // mandatory label for the group
//     label: 'Colors',

//     // optional, presented as buttons beneath help text
//     presets: {
//       // typed from "fields"
//       'Reset to black and white': ({ bg, fg }) => {
//         // function should be provided the 'group' instance so i can set values
//       },
//     },
//     type: 'group',
//   },
//   {
//     expandable: true,
//     fields: {
//       ecc: {
//         // field: this.form.ecc (or whatever the signal form binds to elements)
//         options: {
//           H: 'High',
//           L: 'Low',
//           M: 'Medium',
//           Q: 'Quartile',
//         },
//         presets: {
//           Recommended: 'M',
//         },
//         type: 'select',
//       },
//       margin: { type: 'number' },
//       scale: { type: 'number' },
//     },
//     label: 'Advanced options',
//     type: 'group',
//   },
// ];

/**
 * The QR design being edited on a link page. Provided by the page so
 * the designer and the page's quick actions render the same code.
 */
@Injectable()
export class QrDesignState {
  readonly #model = signal<QrDesign>(INITIAL_QR_DESIGN);

  readonly form = form(this.#model, (path) => {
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

    const scaleMessage = `Enter a whole number from ${QR_MIN_SCALE} to ${QR_MAX_SCALE}, or leave it blank. Images fit ${QR_DEFAULTS.size} px until then.`;
    min(path.scale, QR_MIN_SCALE, { message: scaleMessage });
    max(path.scale, QR_MAX_SCALE, { message: scaleMessage });
    validate(path.scale, ({ value }) => {
      const scale = value();
      return scale === null || Number.isInteger(scale)
        ? undefined
        : { kind: 'integer', message: scaleMessage };
    });
  });

  readonly format = computed(() => this.#model().format);

  /** The design images use; invalid entries fall back to defaults. */
  readonly options = computed<QrRenderOptions>(() => {
    const { bg, ecc, fg, margin, scale } = this.#model();
    return {
      bg,
      ecc,
      fg,
      margin:
        this.form.margin().valid() && margin !== null
          ? margin
          : QR_DEFAULTS.margin,
      scale: this.form.scale().valid() ? scale : null,
    };
  });

  path(
    slug: string,
    format: QrFormat,
    flags?: { download?: boolean; publicHost?: boolean },
  ): string {
    return qrImagePath(slug, format, this.options(), flags);
  }

  resetColors(): void {
    this.#model.update((design) => ({
      ...design,
      bg: QR_DEFAULTS.bg,
      ecc: QR_DEFAULTS.ecc,
      fg: QR_DEFAULTS.fg,
    }));
  }

  setMargin(margin: number): void {
    this.form.margin().value.set(margin);
  }
}
