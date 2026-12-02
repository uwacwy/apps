import {
  computed,
  Directive,
  HostAttributeToken,
  inject,
  input,
} from '@angular/core';
import { type FieldTree } from '@angular/forms/signals';

/**
 * Links a form control to its hint and error text and flags it as
 * invalid, so screen readers announce both. Pair with
 * `<app-field-errors>` and an element with id `<control id>-hint`.
 *
 * @example
 * <input id="org-name" [formField]="form.name"
 *        [appFieldA11y]="form.name" [hasHint]="true" />
 */
@Directive({
  host: {
    '[attr.aria-describedby]': 'describedBy()',
    '[attr.aria-invalid]': 'invalid() ? "true" : null',
  },
  selector: '[appFieldA11y]',
})
export class FieldA11y {
  readonly appFieldA11y = input.required<FieldTree<unknown>>();
  /** Needed only when the host's `id` is bound rather than static. */
  readonly fieldId = input<string>();
  readonly hasHint = input(false);
  protected readonly invalid = computed(
    () => visibleErrors(this.appFieldA11y()).length > 0,
  );
  private readonly staticId = inject(
    new HostAttributeToken('id'),
    {
      optional: true,
    },
  );
  protected readonly describedBy = computed(() => {
    const id = this.fieldId() ?? this.staticId;
    if (!id) return null;
    return (
      [
        this.hasHint() ? `${id}-hint` : null,
        this.invalid() ? `${id}-error` : null,
      ]
        .filter(Boolean)
        .join(' ') || null
    );
  });
}

/** Errors are shown once a field is touched (or the form submitted). */
export function visibleErrors(
  field: FieldTree<unknown>,
): readonly string[] {
  const state = field();
  if (!state.touched()) return [];
  return state
    .errors()
    .map((error) => error.message ?? '')
    .filter(Boolean);
}
