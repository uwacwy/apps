import { Component, computed, input } from '@angular/core';
import { type FieldTree } from '@angular/forms/signals';

import { visibleErrors } from './field-a11y';

/** Inline error text for one control (id `<for>-error`). */
@Component({
  selector: 'app-field-errors',
  template: `
    @if (messages().length) {
      <p class="field__error" [id]="for() + '-error'">
        <span class="visually-hidden" i18n="@@fieldErrorPrefix"
          >Error:</span
        >
        @for (message of messages(); track $index) {
          {{ message }}
        }
      </p>
    }
  `,
})
export class FieldErrors {
  readonly field = input.required<FieldTree<unknown>>();
  readonly for = input.required<string>();
  protected readonly messages = computed(() =>
    visibleErrors(this.field()),
  );
}
