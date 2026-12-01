import {
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

let nextId = 0;

/**
 * A button that asks for confirmation in a modal `<dialog>` before a
 * destructive action. The native dialog traps focus, closes on
 * Escape and returns focus to the button.
 */
@Component({
  selector: 'app-confirm-button',
  template: `
    <button
      class="button"
      [class.button--danger]="danger()"
      [class.button--secondary]="!danger()"
      [disabled]="disabled()"
      type="button"
      (click)="open()"
    >
      <ng-content />
    </button>
    <dialog
      #dialog
      class="dialog"
      [attr.aria-labelledby]="id + '-title'"
      [attr.aria-describedby]="id + '-message'"
      (close)="onClose()"
    >
      <form method="dialog">
        <h2 class="dialog__title" [id]="id + '-title'">
          {{ title() }}
        </h2>
        <p [id]="id + '-message'">{{ message() }}</p>
        <div class="actions">
          <button
            class="button"
            [class.button--danger]="danger()"
            type="submit"
            value="confirm"
          >
            {{ confirmLabel() }}
          </button>
          <button
            autofocus
            class="button button--secondary"
            type="submit"
            value="cancel"
            i18n="@@confirmCancel"
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class ConfirmButton {
  readonly confirmed = output();
  readonly confirmLabel = input.required<string>();
  readonly danger = input(true);
  readonly disabled = input(false);
  readonly message = input.required<string>();
  readonly title = input.required<string>();
  protected readonly id = `confirm-${String(nextId++)}`;
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected onClose(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.returnValue === 'confirm') {
      dialog.returnValue = '';
      this.confirmed.emit();
    }
  }

  protected open(): void {
    const dialog = this.dialog().nativeElement;
    dialog.returnValue = '';
    dialog.showModal();
  }
}
