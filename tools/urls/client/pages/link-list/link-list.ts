import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { QR_DEFAULTS } from '@urls/shared';
import { firstValueFrom } from 'rxjs';

import { URLS_HOST } from '../../integration';
import { QrClipboard } from '../../services/qr-clipboard';
import { UrlsApiClient } from '../../services/urls-api-client';
import {
  type AsyncAction,
  LabeledButtonGroup,
} from '../link-detail/labeled-action-group';
import {
  type QrFormat,
  qrImagePath,
  type QrRenderOptions,
} from '../link-detail/qr-design';

const PAGE_SIZE = 25;
const DEFAULT_OPTIONS: QrRenderOptions = {
  bg: QR_DEFAULTS.bg,
  ecc: QR_DEFAULTS.ecc,
  fg: QR_DEFAULTS.fg,
  margin: QR_DEFAULTS.margin,
  scale: null,
};
const copying = { busy: 'Copying', done: 'Copied' };
type Sort = 'created' | 'hits' | 'slug' | 'title';

@Component({
  imports: [DatePipe, LabeledButtonGroup, RouterLink],
  selector: 'app-link-list',
  styles: `
    .filters {
      align-items: end;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .table {
      border-collapse: collapse;
      width: 100%;
    }
    .table th,
    .table td {
      border-bottom: 1px solid #767676;
      padding: var(--space-2);
      text-align: start;
    }
    .target {
      max-width: 24rem;
      overflow-wrap: anywhere;
    }
    .pager {
      display: flex;
      gap: var(--space-3);
    }
    .visually-hidden {
      clip-path: inset(50%);
      height: 1px;
      overflow: hidden;
      position: absolute;
      width: 1px;
    }
    .text-end {
      text-align: end;
    }
    .nowrap {
      white-space: nowrap;
    }
  `,
  template: `
    <div class="container stack page">
      <h1>Short links</h1>
      <p>
        <a class="button" routerLink="new">New short link</a>
      </p>

      <form
        class="filters"
        role="search"
        (submit)="$event.preventDefault()"
      >
        <div class="field">
          <label class="field__label" for="q">Search</label>
          <input
            class="field__control"
            id="q"
            type="search"
            [value]="q()"
            (input)="setQuery($any($event.target).value)"
          />
        </div>
        <div class="field">
          <label class="field__label" for="sort">Sort by</label>
          <select
            class="field__control"
            id="sort"
            [value]="sort()"
            (change)="setSort($any($event.target).value)"
          >
            <option value="created">Newest</option>
            <option value="hits">Most visited</option>
            <option value="slug">Short name</option>
            <option value="title">Title</option>
          </select>
        </div>
        <div class="field">
          <label>
            <input
              type="checkbox"
              [checked]="mine()"
              (change)="setMine($any($event.target).checked)"
            />
            Only my links
          </label>
        </div>
      </form>

      @if (links.error()) {
        <p role="alert">
          We couldn't load the links. Try again.
        </p>
      } @else if (links.hasValue()) {
        @let data = links.value();
        <p role="status">
          {{ data.total }}
          {{ data.total === 1 ? 'link' : 'links' }}
        </p>
        @if (data.items.length) {
          <table class="table">
            <caption class="visually-hidden">
              Short links
            </caption>
            <thead>
              <tr>
                <th scope="col">Link</th>
                <th scope="col">Clicks</th>
                <th scope="col">Scans</th>
                <th scope="col">Created</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              @for (link of data.items; track link.id) {
                <tr>
                  <th scope="row">
                    <a [routerLink]="[link.id]">
                      {{ link.title || link.slug }}
                    </a>
                    <div>
                      <code
                        >{{ link.slug }}&nbsp;{{ '→' }}&nbsp;{{
                          link.targetUrl
                        }}</code
                      >
                      @if (link.disabled) {
                        (disabled)
                      }
                    </div>
                  </th>
                  <td>{{ link.hits.link }}</td>
                  <td>{{ link.hits.qr }}</td>
                  <td>
                    {{ link.createdAt | date: 'mediumDate' }}
                  </td>
                  <td class="text-end nowrap">
                    <app-labeled-action-group
                      [actions]="copyActions(link.slug)"
                      [label]="'Copy'"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <nav aria-label="Pagination" class="pager">
            <button
              class="button button--secondary"
              type="button"
              [disabled]="offset() === 0"
              (click)="offset.set(offset() - pageSize)"
            >
              Previous
            </button>
            <button
              class="button button--secondary"
              type="button"
              [disabled]="offset() + pageSize >= data.total"
              (click)="offset.set(offset() + pageSize)"
            >
              Next
            </button>
          </nav>
        } @else {
          <p>No links match.</p>
        }
      } @else {
        <p role="status">Loading…</p>
      }
      <p role="status">{{ clipboard.message() }}</p>
    </div>
  `,
})
export class LinkList {
  protected readonly clipboard = inject(QrClipboard);
  protected readonly links = resource({
    loader: ({ params }) =>
      firstValueFrom(this.api.listLinks(params)),
    params: () => ({
      limit: PAGE_SIZE,
      mine: this.mine() ? ('1' as const) : undefined,
      offset: this.offset(),
      q: this.q(),
      sort: this.sort(),
    }),
  });
  protected readonly mine = signal(false);
  protected readonly offset = signal(0);
  private readonly config = resource({
    loader: () => this.host.loadConfig(),
  });
  /** Short-host origin without a trailing slash. */
  protected readonly origin = computed(() =>
    this.config.hasValue()
      ? this.config.value().shortBaseUrl.replace(/\/+$/, '')
      : '',
  );
  protected readonly pageSize = PAGE_SIZE;
  protected readonly q = signal('');
  protected readonly sort = signal<Sort>('created');
  private readonly api = inject(UrlsApiClient);
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private readonly host = inject(URLS_HOST);

  constructor() {
    this.host.setPageTitle('Short links');
  }

  protected copyActions(
    slug: string,
  ): Record<string, AsyncAction> {
    const copyQr =
      (format: QrFormat): AsyncAction =>
      ({ statuses }) =>
        statuses(
          () =>
            this.clipboard.copyImage(
              qrImagePath(slug, format, DEFAULT_OPTIONS),
              format,
            ),
          copying,
          200,
        );
    return {
      'Short Link': ({ statuses }) =>
        statuses(
          () =>
            this.clipboard.copyText(`${this.origin()}/${slug}`),
          copying,
          200,
        ),

      SVG: copyQr('svg'),
      // eslint-disable-next-line perfectionist/sort-objects
      PNG: copyQr('png'),
    };
  }

  protected setMine(value: boolean): void {
    this.mine.set(value);
    this.offset.set(0);
  }

  protected setQuery(value: string): void {
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.q.set(value);
      this.offset.set(0);
    }, 250);
  }

  protected setSort(value: Sort): void {
    this.sort.set(value);
    this.offset.set(0);
  }
}
