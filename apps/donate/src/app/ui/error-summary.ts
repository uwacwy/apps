import {
  afterNextRender,
  Component,
  computed,
  type ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  type FieldTree,
  type ValidationError,
} from '@angular/forms/signals';

let nextId = 0;

/**
 * Lists every problem after a failed submit and takes focus, so
 * keyboard and screen reader users learn what to fix. Each entry
 * links to its control; form-level (server) errors are plain text.
 */
@Component({
  selector: 'app-error-summary',
  template: `
    @if (errors().length) {
      <div
        #box
        class="error-summary"
        tabindex="-1"
        [attr.aria-labelledby]="headingId"
      >
        <h2 [id]="headingId" i18n="@@errorSummaryTitle">
          There is a problem
        </h2>
        <ul>
          @for (error of errors(); track $index) {
            <li>
              @if (!isLinkable(error)) {
                {{ error.message }}
              } @else {
                <a href="#" (click)="focusField($event, error)">
                  {{ error.message }}
                </a>
              }
            </li>
          }
        </ul>
      </div>
    }
  `,
})
export class ErrorSummary {
  readonly form = input.required<FieldTree<unknown>>();
  private readonly shown = signal(false);
  protected readonly errors = computed(() =>
    this.shown()
      ? this.form()()
          .errorSummary()
          .filter((error) => error.message)
      : [],
  );
  protected readonly headingId = `error-summary-${String(nextId++)}`;
  private readonly box =
    viewChild<ElementRef<HTMLElement>>('box');
  private readonly injector = inject(Injector);

  /** Clears the summary (e.g. after a successful save). */
  hide(): void {
    this.shown.set(false);
  }

  /** Reveals the summary and moves focus to it. */
  show(): void {
    this.shown.set(true);
    afterNextRender(
      () => {
        this.box()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected focusField(
    event: Event,
    error: ValidationError.WithFieldTree,
  ): void {
    event.preventDefault();
    error.fieldTree().focusBoundControl();
  }

  /** Form-level errors and unbound fields have nothing to focus. */
  protected isLinkable(
    error: ValidationError.WithFieldTree,
  ): boolean {
    return (
      error.fieldTree !== this.form() &&
      error.fieldTree().formFieldBindings().length > 0
    );
  }
}
