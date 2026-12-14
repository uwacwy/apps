import type { Link } from '@urls/shared';

import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { StatusIndicator } from '@uwacwy/ui/status-indicator';

import type { QrFormat } from '../../shared/qr-design';

import {
  type AsyncAction,
  LabeledButtonGroup,
} from '../../shared/labeled-action-group/labeled-action-group';
import { QrClipboard } from '../../shared/qr-clipboard';
import { LinkOwnerActions } from '../link-owner-actions/link-owner-actions';
import { LINK_STATUS_LABELS, linkStatus } from '../link-status';
import { QrDesignState } from '../qr-design-state';

const copying = { busy: 'Copying', done: 'Copied' };

/** Read-only overview of a link: status, short URL, target and notes. */
@Component({
  imports: [
    DatePipe,
    LabeledButtonGroup,
    LinkOwnerActions,
    StatusIndicator,
  ],
  selector: 'app-link-summary',
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }
    .quick {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-3);
      justify-content: space-between;
    }
    .copy-row {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-3);
    }
    .copy-row > code {
      flex: 1 1 14rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .wrap {
      overflow-wrap: anywhere;
    }
    .mb-0 {
      margin-bottom: 0;
    }
    .mb-1 {
      margin-bottom: var(--space-1);
    }
    .notes {
      font-size: 120%;
    }
    a[target='_blank'] {
      text-decoration: none;
    }
    a[target='_blank']:hover {
      text-decoration: underline;
    }
    a[target='_blank']::after {
      content: '↗';
    }
  `,
  template: `
    @let l = link();
    <section class="quick">
      <span class="copy-row">
        <app-status-indicator
          [label]="statusLabels[status()]"
          [tone]="status()"
        >
          @switch (status()) {
            @case ('inactive') {
              Disabled. Visitors aren't redirected.
            }
            @case ('error') {
              Expired {{ l.expiresAt | date: 'medium' }}.
              Visitors aren't redirected.
            }
            @case ('warning') {
              Redirecting until
              {{ l.expiresAt | date: 'medium' }}.
            }
            @default {
              Redirecting visitors. No expiration date.
            }
          }
        </app-status-indicator>
        <code>https://uwacwy.org/{{ l.slug }}</code>
        <a
          class="button button--small button--secondary"
          target="_blank"
          [href]="shortUrl()"
        >
          Open
        </a>
      </span>
      <app-labeled-action-group
        label="Copy"
        [actions]="copyActions()"
      />
    </section>

    <div class="quick">
      <p class="wrap mb-0">
        Redirects to
        <a target="_blank" [href]="l.targetUrl">{{
          l.targetUrl
        }}</a>
      </p>
      @if (l.editable) {
        <app-link-owner-actions [linkId]="l.id" />
      }
    </div>

    @if (paragraphs().length) {
      <div class="notes">
        @for (paragraph of paragraphs(); track $index) {
          <p class="mb-1">{{ paragraph }}</p>
        }
      </div>
    }
  `,
})
export class LinkSummary {
  readonly link = input.required<Link>();
  /** Short-host origin without a trailing slash. */
  readonly origin = input.required<string>();

  protected readonly shortUrl = computed(
    // demo only
    // () => `https://uwacwy.org/${this.link().slug}`,
    () => `${this.origin()}/${this.link().slug}`,
  );
  protected readonly copyActions = computed(
    (): Record<string, AsyncAction> => {
      const shortUrl = this.shortUrl();
      const copyQr =
        (format: QrFormat): AsyncAction =>
        ({ statuses }) =>
          statuses(
            () =>
              this.#clipboard.copyImage(
                this.#qr.path(this.link().slug, format),
                format,
              ),
            copying,
            200,
          );
      return {
        'Short Link': ({ setLabel, waitAtLeast }) =>
          setLabel('Copying')
            .then(() =>
              waitAtLeast(500, () =>
                this.#clipboard.copyText(shortUrl),
              ),
            )
            .then(() => setLabel('Copied')),
        // eslint-disable-next-line perfectionist/sort-objects
        'QR .svg': copyQr('svg'),
        // eslint-disable-next-line perfectionist/sort-objects
        'QR .png': copyQr('png'),
      };
    },
  );

  protected readonly paragraphs = computed(() => {
    const notes = this.link().notes;
    return notes ? notes.split('\n\n') : [];
  });

  protected readonly status = computed(() =>
    linkStatus(this.link(), Date.now()),
  );

  protected readonly statusLabels = LINK_STATUS_LABELS;

  readonly #clipboard = inject(QrClipboard);

  readonly #qr = inject(QrDesignState);
}
