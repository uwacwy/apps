import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { UrlsApiClient } from '../../services/urls-api-client';

/** Edit and delete controls for a link the user may change. */
@Component({
  imports: [RouterLink],
  selector: 'app-link-owner-actions',
  template: `
    <div class="button-row">
      <a class="button button--small" routerLink="edit">Edit</a>
      @if (confirmingDelete()) {
        <span role="alert">Delete this link permanently?</span>
        <button
          class="button button--small button--danger"
          type="button"
          (click)="remove()"
        >
          Yes, delete
        </button>
        <button
          class="button button--small button--secondary"
          type="button"
          (click)="confirmingDelete.set(false)"
        >
          Keep
        </button>
      } @else {
        <button
          class="button button--small button--secondary"
          type="button"
          (click)="confirmingDelete.set(true)"
        >
          Delete
        </button>
      }
    </div>
  `,
})
export class LinkOwnerActions {
  readonly linkId = input.required<number>();

  protected readonly confirmingDelete = signal(false);

  readonly #api = inject(UrlsApiClient);
  readonly #router = inject(Router);

  protected remove(): void {
    this.#api.deleteLink(this.linkId()).subscribe(() => {
      void this.#router.navigate(['/urls']);
    });
  }
}
