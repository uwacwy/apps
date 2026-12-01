import {
  Component,
  computed,
  input,
  model,
  signal,
} from '@angular/core';

import {
  COLOR_STEP,
  shiftHex,
  toSixDigitHex,
} from './theme-css';

/**
 * One color token: a hex text field plus a "darken / picker /
 * lighten" button group. Darken and lighten step each RGB channel
 * by #11, clamped to 00–ff.
 */
@Component({
  host: { class: 'color-editor' },
  selector: 'app-color-editor',
  styles: `
    :host {
      display: grid;
      gap: var(--space-1);
      justify-items: start;
    }

    .field__label,
    .field__hint,
    .field__error {
      margin: 0;
    }

    .color-editor__text {
      inline-size: 9ch;
      max-inline-size: 100%;
      min-inline-size: 8rem;
    }

    .color-editor__group {
      display: inline-flex;
    }

    .color-editor__step,
    .color-editor__picker {
      block-size: 2.75rem;
      border: 2px solid var(--color-border);
      margin: 0;
      position: relative;
    }

    .color-editor__step {
      align-items: center;
      background: var(--color-surface);
      color: var(--color-text);
      cursor: pointer;
      display: inline-flex;
      font: inherit;
      font-size: 1.25rem;
      font-weight: 700;
      inline-size: 2.75rem;
      justify-content: center;
      padding: 0;

      &:first-child {
        border-end-start-radius: var(--radius);
        border-start-start-radius: var(--radius);
      }

      &:last-child {
        border-end-end-radius: var(--radius);
        border-start-end-radius: var(--radius);
      }

      &:hover:not([aria-disabled='true']) {
        background: var(--color-surface-alt);
        color: var(--color-on-surface-alt);
      }

      &[aria-disabled='true'] {
        cursor: not-allowed;
        opacity: 0.45;
      }
    }

    .color-editor__picker {
      background: var(--color-surface);
      border-inline: 0;
      inline-size: 3rem;
      padding: 0.125rem;
    }

    .color-editor__step:focus-visible,
    .color-editor__picker:focus-visible {
      z-index: 1;
    }
  `,
  template: `
    <label
      class="field__label"
      [class.visually-hidden]="hideLabel()"
      [for]="inputId()"
      >{{ label() }}</label
    >
    <p class="field__hint" [id]="inputId() + '-hint'">
      <span i18n="@@colorEditorDefault">Default:</span>
      {{ defaultValue() }}
    </p>
    @if (invalid()) {
      <p class="field__error" [id]="inputId() + '-error'">
        <span class="visually-hidden" i18n="@@fieldErrorPrefix"
          >Error:</span
        >
        <span i18n="@@themeEditorHexInvalid"
          >Enter a hex color such as #0044b5.</span
        >
      </p>
    }
    <input
      class="field__control color-editor__text"
      spellcheck="false"
      type="text"
      [attr.aria-describedby]="
        inputId() +
        '-hint' +
        (invalid() ? ' ' + inputId() + '-error' : '')
      "
      [attr.aria-invalid]="invalid()"
      [id]="inputId()"
      [value]="value()"
      (input)="onInput($event)"
    />
    <div class="color-editor__group">
      <button
        class="color-editor__step"
        type="button"
        [attr.aria-disabled]="!canDarken()"
        (click)="step(-1)"
      >
        <span aria-hidden="true">−</span>
        <span class="visually-hidden" i18n="@@colorEditorDarken"
          >Darken {{ label() }}</span
        >
      </button>
      <input
        class="color-editor__picker"
        type="color"
        [attr.aria-label]="pickerLabel()"
        [value]="pickerValue()"
        (input)="onInput($event)"
      />
      <button
        class="color-editor__step"
        type="button"
        [attr.aria-disabled]="!canLighten()"
        (click)="step(1)"
      >
        <span aria-hidden="true">+</span>
        <span class="visually-hidden" i18n="@@colorEditorLighten"
          >Lighten {{ label() }}</span
        >
      </button>
    </div>
    <span aria-live="polite" class="visually-hidden">{{
      announcement()
    }}</span>
  `,
})
export class ColorEditor {
  /** Shown as the hint and used when `value` is not a hex color. */
  readonly defaultValue = input.required<string>();
  /** Visually hide the label when headers already name the field. */
  readonly hideLabel = input(false);
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly value = model.required<string>();

  protected readonly announcement = signal('');
  private readonly hex = computed(() =>
    toSixDigitHex(this.value()),
  );
  protected readonly canDarken = computed(() => {
    const hex = this.hex();
    return hex !== null && hex !== '#000000';
  });
  protected readonly canLighten = computed(() => {
    const hex = this.hex();
    return hex !== null && hex !== '#ffffff';
  });
  protected readonly invalid = computed(
    () => this.hex() === null,
  );
  protected readonly pickerLabel = computed(
    () =>
      $localize`:@@themeEditorPicker:${this.label()}:colorName: color picker`,
  );
  protected readonly pickerValue = computed(
    () =>
      this.hex() ??
      toSixDigitHex(this.defaultValue()) ??
      '#000000',
  );

  protected onInput(event: Event): void {
    this.announcement.set('');
    this.value.set((event.target as HTMLInputElement).value);
  }

  /** `aria-disabled` keeps focus on the button at #000000/#ffffff. */
  protected step(direction: -1 | 1): void {
    const allowed =
      direction < 0 ? this.canDarken() : this.canLighten();
    if (!allowed) return;
    const next = shiftHex(this.value(), direction * COLOR_STEP);
    if (next === null) return;
    this.value.set(next);
    this.announcement.set(`${this.label()}: ${next}`);
  }
}
