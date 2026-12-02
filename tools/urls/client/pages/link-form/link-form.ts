import {
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { slugProblem, targetUrlSchema } from '@urls/shared';
import { firstValueFrom } from 'rxjs';

import { URLS_HOST } from '../../integration';
import { UrlsApiClient } from '../../services/urls-api-client';

@Component({
  imports: [RouterLink],
  selector: 'app-link-form',
  template: `
    <div class="container stack page">
      <h1>
        {{ editing() ? 'Edit short link' : 'New short link' }}
      </h1>

      @if (errorMessage(); as message) {
        <p role="alert">{{ message }}</p>
      }

      <form class="stack" novalidate (submit)="submit($event)">
        <div class="field">
          <label class="field__label" for="targetUrl"
            >Destination</label
          >
          <input
            aria-describedby="targetUrl-error"
            class="field__control"
            id="targetUrl"
            inputmode="url"
            type="url"
            [attr.aria-invalid]="targetError() ? 'true' : null"
            [value]="targetUrl()"
            (input)="targetUrl.set($any($event.target).value)"
          />
          <p class="field__error" id="targetUrl-error">
            {{ targetError() }}
          </p>
        </div>

        <div class="field">
          <label class="field__label" for="title">
            Title (optional)
          </label>
          <input
            class="field__control"
            id="title"
            type="text"
            [value]="title()"
            (input)="title.set($any($event.target).value)"
          />
        </div>

        <div class="field">
          <label class="field__label" for="slug"
            >Short name</label
          >
          <input
            aria-describedby="slug-hint slug-error"
            autocapitalize="off"
            class="field__control"
            id="slug"
            spellcheck="false"
            type="text"
            [attr.aria-invalid]="slugError() ? 'true' : null"
            [readOnly]="editing()"
            [value]="slug()"
            (input)="slug.set($any($event.target).value.trim())"
          />
          <p class="field__hint" id="slug-hint">
            @if (editing()) {
              The short name can't change, so printed codes keep
              working.
            } @else {
              Leave blank to generate one. Letters, numbers,
              hyphens and underscores, 3 to 64 characters.
            }
          </p>
          <p class="field__error" id="slug-error" role="status">
            {{ slugError() }}
          </p>
          @if (slugOk()) {
            <p role="status">That short name is available.</p>
          }
        </div>

        <div class="field">
          <label class="field__label" for="expires">
            Expires (optional)
          </label>
          <input
            class="field__control"
            id="expires"
            type="datetime-local"
            [value]="expires()"
            (input)="expires.set($any($event.target).value)"
          />
        </div>

        <div class="field">
          <label class="field__label" for="notes">
            Notes (optional)
          </label>
          <textarea
            class="field__control"
            id="notes"
            rows="3"
            [value]="notes()"
            (input)="notes.set($any($event.target).value)"
          ></textarea>
        </div>

        @if (editing()) {
          <div class="field">
            <label>
              <input
                type="checkbox"
                [checked]="disabled()"
                (change)="
                  disabled.set($any($event.target).checked)
                "
              />
              Disabled (visitors see "no longer available")
            </label>
          </div>
        }

        <div class="button-row">
          <button
            class="button"
            type="submit"
            [disabled]="saving()"
          >
            {{ saving() ? 'Saving…' : 'Save' }}
          </button>
          <a class="button button--secondary" routerLink="/urls">
            Cancel
          </a>
        </div>
      </form>
    </div>
  `,
})
export class LinkForm {
  readonly id = input<string>();
  protected readonly availability = resource({
    loader: async ({ params }) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return firstValueFrom(this.api.checkSlug(params));
    },
    params: () => {
      const slug = this.slug();
      return !this.editing() && slug && !slugProblem(slug)
        ? slug
        : undefined;
    },
  });
  protected readonly disabled = signal(false);
  protected readonly editing = computed(
    () => this.id() !== undefined,
  );
  protected readonly errorMessage = signal('');
  protected readonly existing = resource({
    loader: async ({ params }) => {
      const link = await firstValueFrom(
        this.api.getLink(params),
      );
      this.targetUrl.set(link.targetUrl);
      this.title.set(link.title ?? '');
      this.slug.set(link.slug);
      this.expires.set(toLocalInput(link.expiresAt));
      this.notes.set(link.notes ?? '');
      this.disabled.set(link.disabled);
      return link;
    },
    params: () => (this.id() ? Number(this.id()) : undefined),
  });
  protected readonly expires = signal('');
  protected readonly notes = signal('');
  protected readonly saving = signal(false);
  protected readonly slug = signal('');
  protected readonly slugError = computed(() => {
    const slug = this.slug();
    if (this.editing() || !slug) {
      return '';
    }
    const problem = slugProblem(slug);
    if (problem) {
      return problem;
    }
    const result = this.availability.hasValue()
      ? this.availability.value()
      : undefined;
    return result && !result.available
      ? (result.reason ?? 'That short name is taken.')
      : '';
  });
  protected readonly slugOk = computed(
    () =>
      !this.editing() &&
      !!this.slug() &&
      !slugProblem(this.slug()) &&
      this.availability.hasValue() &&
      this.availability.value().available,
  );
  protected readonly submitted = signal(false);

  protected readonly targetUrl = signal('');

  protected readonly targetError = computed(() => {
    if (!this.submitted() && !this.targetUrl()) {
      return '';
    }
    return targetUrlSchema.safeParse(this.targetUrl()).success
      ? ''
      : 'Enter a full web address starting with https://';
  });

  protected readonly title = signal('');

  private readonly api = inject(UrlsApiClient);

  private readonly router = inject(Router);

  constructor() {
    inject(URLS_HOST).setPageTitle('Short link');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (
      this.targetError() ||
      !this.targetUrl() ||
      this.slugError()
    ) {
      this.errorMessage.set(
        'Fix the highlighted fields and try again.',
      );
      return;
    }
    this.errorMessage.set('');
    this.saving.set(true);
    const common = {
      expiresAt: this.expires()
        ? new Date(this.expires()).toISOString()
        : null,
      notes: this.notes(),
      targetUrl: this.targetUrl(),
      title: this.title(),
    };
    const request = this.editing()
      ? this.api.updateLink(Number(this.id()), {
          ...common,
          disabled: this.disabled(),
        })
      : this.api.createLink({
          ...common,
          slug: this.slug() || null,
        });
    request.subscribe({
      error: () => {
        this.saving.set(false);
        this.errorMessage.set(
          'We could not save the link. The short name may already be taken.',
        );
      },
      next: (link) => {
        void this.router.navigate(['/urls', link.id]);
      },
    });
  }
}

/** Converts an ISO instant to the value a datetime-local input expects. */
function toLocalInput(iso: null | string): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
