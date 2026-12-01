import {
  Component,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  minLength,
  required,
  type TreeValidationResult,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { type OrgStatus } from '@donate/shared/org';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle, ORG_STATUS_LABELS } from '../admin-page';
import { OrgContext } from './org-context';

const STATUS_HINTS: Record<OrgStatus, string> = {
  archived: $localize`:@@orgStatusArchivedHint:Hidden; employees can no longer sign in.`,
  draft: $localize`:@@orgStatusDraftHint:Not visible to the public yet.`,
  published: $localize`:@@orgStatusPublishedHint:The giving page is public and can be found by search engines.`,
};

@Component({
  imports: [
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
    RouterLink,
  ],
  selector: 'app-org-details',
  template: `
    <h1 i18n="@@orgDetailsHeading">Details</h1>
    <p>
      <span i18n="@@orgDetailsPublicPage">Giving page:</span>
      <a [routerLink]="['/', org().slug]">/{{ org().slug }}</a>
    </p>
    <app-error-summary [form]="detailsForm" />
    <form [formRoot]="detailsForm">
      <div class="field">
        <label
          class="field__label"
          for="org-name"
          i18n="@@orgDetailsNameLabel"
          >Organization name</label
        >
        <app-field-errors
          [field]="detailsForm.name"
          for="org-name"
        />
        <input
          autocomplete="organization"
          class="field__control"
          id="org-name"
          type="text"
          [appFieldA11y]="detailsForm.name"
          [formField]="detailsForm.name"
        />
      </div>
      @if (ctx.isPlatformAdmin()) {
        <fieldset class="field">
          <legend i18n="@@orgDetailsStatusLegend">Status</legend>
          @for (status of statuses; track status) {
            <label class="choice">
              <input
                type="radio"
                [formField]="detailsForm.status"
                [value]="status"
              />
              <span>
                {{ statusLabels[status] }}
                <span class="field__hint"
                  >— {{ statusHints[status] }}</span
                >
              </span>
            </label>
          }
        </fieldset>
      } @else {
        <p>
          <span i18n="@@orgDetailsStatusLabel">Status:</span>
          {{ statusLabels[org().status] }}
          ({{ statusHints[org().status] }})
        </p>
      }
      <div class="actions">
        <button
          class="button"
          type="submit"
          [disabled]="detailsForm().submitting()"
          i18n="@@orgDetailsSave"
        >
          Save details
        </button>
        <p class="status-message" role="status">{{ saved() }}</p>
      </div>
    </form>
  `,
})
export class OrgDetailsPage {
  protected readonly ctx = inject(OrgContext);
  protected readonly org = this.ctx.current;
  private readonly model = linkedSignal(() => ({
    name: this.org().name,
    status: this.org().status,
  }));
  protected readonly detailsForm = form(
    this.model,
    (path) => {
      required(path.name, {
        message: $localize`:@@orgCreateNameRequired:Enter the organization's name.`,
      });
      minLength(path.name, 2, {
        message: $localize`:@@orgCreateNameShort:The name must be at least 2 characters.`,
      });
      maxLength(path.name, 200, {
        message: $localize`:@@orgCreateNameLong:The name must be 200 characters or fewer.`,
      });
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.saved.set('');
          const { name, status } = field().value();
          try {
            const org = await this.api.updateOrg(
              this.org().slug,
              {
                name: name.trim(),
                ...(this.ctx.isPlatformAdmin()
                  ? { status }
                  : {}),
              },
            );
            this.summary().hide();
            this.ctx.set(org);
            this.saved.set(
              $localize`:@@orgDetailsSaved:Details saved.`,
            );
            return undefined;
          } catch (error: unknown) {
            this.summary().show();
            return {
              fieldTree: field,
              kind: 'server',
              message: apiErrorMessage(error),
            };
          }
        },
        onInvalid: () => {
          this.summary().show();
        },
      },
    },
  );
  protected readonly saved = signal('');
  protected readonly statuses: readonly OrgStatus[] = [
    'draft',
    'published',
    'archived',
  ];
  protected readonly statusHints = STATUS_HINTS;
  protected readonly statusLabels = ORG_STATUS_LABELS;
  private readonly api = inject(AdminApi);
  private readonly summary = viewChild.required(ErrorSummary);

  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgDetailsTitle:Details – ${this.org().name}:orgName:`,
    );
  }
}
