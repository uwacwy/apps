import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { URLS_HOST } from '../integration';
import { UrlsApiClient } from '../shared/urls-api-client';
import { LinkStats } from './link-stats/link-stats';
import { LinkSummary } from './link-summary/link-summary';
import { QrDesignState } from './qr-design-state';
import { QrDesigner } from './qr-designer/qr-designer';

/** Loads a link and lays out its summary, QR designer and stats. */
@Component({
  imports: [
    DatePipe,
    LinkStats,
    LinkSummary,
    QrDesigner,
    RouterLink,
  ],
  providers: [QrDesignState],
  selector: 'app-link-detail',
  styles: `
    .mb-1 {
      margin-bottom: var(--space-1);
    }
    .audit {
      border-top: 1px solid var(--color-border);
      color: var(--color-text-muted);
      font-size: 0.9rem;
      padding-block-start: var(--space-3);
    }
  `,
  template: `
    <div class="container stack page">
      <p><a routerLink="/urls">← back to Links</a></p>

      @if (link.error()) {
        <h1>Link not found</h1>
        <p role="alert">
          This link doesn't exist or you don't have access to it.
        </p>
      } @else if (link.hasValue()) {
        @let l = link.value();
        <h1 class="mb-1">{{ l.title || l.slug }}</h1>
        <app-link-summary [link]="l" [origin]="origin()" />

        <section aria-labelledby="qr-h" class="stack">
          <h2 id="qr-h">Custom QR code</h2>
          <p>
            Generate and download/copy QR codes suitable for
            print and social media.
          </p>
          <app-qr-designer
            [origin]="origin()"
            [slug]="l.slug"
            [title]="l.title"
          />
        </section>

        <app-link-stats
          [createdAt]="l.createdAt"
          [linkId]="l.id"
        />

        <footer class="audit">
          <p>
            Created by {{ l.ownerName ?? 'an unknown user' }} on
            {{ l.createdAt | date: 'medium' }}.
            @if (l.updatedAt !== l.createdAt) {
              Last updated {{ l.updatedAt | date: 'medium' }}.
            }
            {{ l.hits.link }} clicks and {{ l.hits.qr }} scans
            since it was created.
          </p>
        </footer>
      } @else {
        <p role="status">Loading…</p>
      }
    </div>
  `,
})
export class LinkDetail {
  readonly id = input.required<string>();

  protected readonly link = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.#api.getLink(params),
  });
  readonly #config = resource({
    loader: () => this.#host.loadConfig(),
  });

  /** Short-host origin without a trailing slash. */
  protected readonly origin = computed(() =>
    this.#config.hasValue()
      ? this.#config.value().shortBaseUrl.replace(/\/+$/, '')
      : '',
  );

  readonly #api = inject(UrlsApiClient);

  readonly #host = inject(URLS_HOST);

  constructor() {
    this.#host.setPageTitle('Short link details');
    effect(() => {
      if (this.link.hasValue()) {
        const link = this.link.value();
        this.#host.setPageTitle(link.title ?? link.slug);
      }
    });
  }
}
