import { DatePipe } from '@angular/common';
import {
  Component,
  inject,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { URLS_HOST } from '../../integration';
import { UrlsApiClient } from '../../services/urls-api-client';

const PAGE_SIZE = 25;
type Sort = 'created' | 'hits' | 'slug' | 'title';

@Component({
  imports: [DatePipe, RouterLink],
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
                <th scope="col">Destination</th>
                <th scope="col">Clicks</th>
                <th scope="col">Scans</th>
                <th scope="col">Created</th>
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
                      <code>{{ link.slug }}</code>
                      @if (link.disabled) {
                        (disabled)
                      }
                    </div>
                  </th>
                  <td class="target">{{ link.targetUrl }}</td>
                  <td>{{ link.hits.link }}</td>
                  <td>{{ link.hits.qr }}</td>
                  <td>
                    {{ link.createdAt | date: 'mediumDate' }}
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
    </div>
  `,
})
export class LinkList {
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
  protected readonly pageSize = PAGE_SIZE;
  protected readonly q = signal('');
  protected readonly sort = signal<Sort>('created');
  private readonly api = inject(UrlsApiClient);
  private debounce: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(URLS_HOST).setPageTitle('Short links');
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
