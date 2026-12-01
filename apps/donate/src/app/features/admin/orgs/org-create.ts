import {
  Component,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  minLength,
  pattern,
  required,
  type TreeValidationResult,
  validate,
} from '@angular/forms/signals';
import { Router } from '@angular/router';
import { RESERVED_SLUGS } from '@donate/shared/org';

import { AdminApi } from '../../../api/admin-api';
import {
  apiErrorMessage,
  apiErrorStatus,
} from '../../../api/api-error';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

@Component({
  imports: [
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
  ],
  selector: 'app-org-create',
  template: `
    <h1 i18n="@@orgCreateHeading">Add an organization</h1>
    <app-error-summary [form]="orgForm" />
    <form [formRoot]="orgForm">
      <div class="field">
        <label
          class="field__label"
          for="org-name"
          i18n="@@orgCreateNameLabel"
          >Organization name</label
        >
        <app-field-errors
          [field]="orgForm.name"
          for="org-name"
        />
        <input
          autocomplete="organization"
          class="field__control"
          id="org-name"
          type="text"
          [appFieldA11y]="orgForm.name"
          [formField]="orgForm.name"
          (input)="onNameInput($event)"
        />
      </div>
      <div class="field">
        <label
          class="field__label"
          for="org-slug"
          i18n="@@orgCreateSlugLabel"
          >Web address</label
        >
        <p
          class="field__hint"
          id="org-slug-hint"
          i18n="@@orgCreateSlugHint"
        >
          Employees visit this address, for example "/uwyo". Use
          lowercase letters, numbers and hyphens. It can't be
          changed later.
        </p>
        <app-field-errors
          [field]="orgForm.slug"
          for="org-slug"
        />
        <input
          autocapitalize="none"
          autocomplete="off"
          class="field__control field__control--short"
          id="org-slug"
          spellcheck="false"
          type="text"
          [appFieldA11y]="orgForm.slug"
          [formField]="orgForm.slug"
          [hasHint]="true"
          (input)="slugEdited = true"
        />
      </div>
      <button
        class="button"
        type="submit"
        [disabled]="orgForm().submitting()"
        i18n="@@orgCreateSubmit"
      >
        Create organization
      </button>
    </form>
  `,
})
export class OrgCreatePage {
  private readonly model = signal({ name: '', slug: '' });
  protected readonly orgForm = form(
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
      required(path.slug, {
        message: $localize`:@@orgCreateSlugRequired:Enter a web address.`,
      });
      pattern(path.slug, SLUG_PATTERN, {
        message: $localize`:@@orgCreateSlugPattern:Use 1 to 63 lowercase letters, numbers or hyphens, starting with a letter or number.`,
      });
      validate(path.slug, ({ value }) =>
        RESERVED_SLUGS.has(value())
          ? {
              kind: 'reserved',
              message: $localize`:@@orgCreateSlugReserved:This address is reserved. Choose another.`,
            }
          : undefined,
      );
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          try {
            const org = await this.api.createOrg({
              name: field.name().value().trim(),
              slug: field.slug().value(),
            });
            await this.router.navigate([
              '/admin/orgs',
              org.slug,
            ]);
            return undefined;
          } catch (error: unknown) {
            this.summary().show();
            return {
              fieldTree:
                apiErrorStatus(error) === 409
                  ? field.slug
                  : field,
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
  protected slugEdited = false;
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly summary = viewChild.required(ErrorSummary);

  constructor() {
    adminTitle(
      () => $localize`:@@orgCreateTitle:Add an organization`,
    );
  }

  protected onNameInput(event: Event): void {
    if (this.slugEdited) return;
    const { value } = event.target as HTMLInputElement;
    this.orgForm.slug().value.set(suggestSlug(value));
  }
}

/** Suggests a web address from an organization name. */
export function suggestSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/, '');
}
