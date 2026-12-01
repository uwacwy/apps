import {
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  type FieldTree,
  form,
  FormField,
  FormRoot,
  pattern,
  required,
  type TreeValidationResult,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { RESERVED_SLUGS } from '@donate/shared/org';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../../../api/api-client';
import {
  apiErrorMessage,
  apiErrorStatus,
} from '../../../api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { safeReturnTo } from '../../../core/auth/return-to';
import { BrandService } from '../../../core/brand.service';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';

@Component({
  imports: [
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
    RouterLink,
  ],
  selector: 'app-admin-sign-in',
  templateUrl: './admin-sign-in.html',
})
export class AdminSignInPage {
  /** Set by the admin guard: `no-access` or `unavailable`. */
  readonly error = input<string>();
  readonly returnTo = input<string>();
  protected readonly brand = inject(BrandService).brand;
  private readonly auth = inject(AuthService);
  protected readonly me = this.auth.me;
  private readonly orgModel = signal({ slug: '' });
  protected readonly orgForm = form(
    this.orgModel,
    (path) => {
      required(path.slug, {
        message: $localize`:@@adminSignInOrgRequired:Enter your organization's web address.`,
      });
      pattern(
        path.slug,
        /^(?:\S*\/)?[A-Za-z0-9][\w-]{0,62}\/?$/,
        {
          message: $localize`:@@adminSignInOrgPattern:Enter the address of your organization's giving page, for example "uwyo".`,
        },
      );
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          const slug = slugFromInput(field.slug().value());
          try {
            if (RESERVED_SLUGS.has(slug)) {
              return this.orgNotFound(field.slug);
            }
            const signIn = await firstValueFrom(
              this.api.getOrgSignIn(slug),
            );
            await this.auth.signIn(
              signIn.connectorId,
              `/admin/orgs/${slug}`,
            );
            return undefined;
          } catch (error: unknown) {
            if (apiErrorStatus(error) === 404) {
              return this.orgNotFound(field.slug);
            }
            this.summary().show();
            return {
              fieldTree: field.slug,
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
  protected readonly origin = computed(
    () =>
      (
        this.brand().siteUrl ?? globalThis.location.origin
      ).replace(/\/+$/, '') + '/',
  );
  protected readonly sessionExpired = this.auth.sessionExpired;
  protected readonly staffError = signal<null | string>(null);
  protected readonly status = this.auth.status;
  private readonly api = inject(ApiClient);
  private readonly summary = viewChild.required(ErrorSummary);

  constructor() {
    adminTitle(
      () => $localize`:@@adminSignInTitle:Administrator sign-in`,
    );
    void this.auth.ready();
  }

  protected async signInStaff(): Promise<void> {
    this.staffError.set(null);
    try {
      const config = await this.auth.getConfig();
      const connectorId = config.platformConnectorIds[0];
      if (!connectorId) {
        throw new Error('No staff sign-in is configured.');
      }
      await this.auth.signIn(
        connectorId,
        safeReturnTo(this.returnTo(), '/admin'),
      );
    } catch (error: unknown) {
      console.error('Staff sign-in failed', error);
      this.staffError.set(apiErrorMessage(error));
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
  }

  private orgNotFound(
    fieldTree: FieldTree<string>,
  ): TreeValidationResult {
    this.summary().show();
    return {
      fieldTree,
      kind: 'server',
      message: $localize`:@@adminSignInOrgNotFound:We couldn't find workplace sign-in for that address. Check the address or contact your administrator.`,
    };
  }
}

/** Accepts a bare slug or a pasted portal address. */
export function slugFromInput(value: string): string {
  const trimmed = value.trim().toLowerCase().replace(/\/+$/, '');
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}
