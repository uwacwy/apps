import {
  Component,
  computed,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  pattern,
  required,
  type TreeValidationResult,
  validate,
} from '@angular/forms/signals';
import {
  type Idp,
  type IdpTestResult,
} from '@donate/shared/idp';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { ConfirmButton } from '../../../ui/confirm-button';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';
import { OrgContext } from './org-context';

const CLAIM = /^(?:[A-Za-z_][\w:.-]{0,99})?$/;
const SCOPES =
  /^[\x21\x23-\x5B\x5D-\x7E]+(?:\s+[\x21\x23-\x5B\x5D-\x7E]+)*$/;

interface IdpModel {
  claimEmail: string;
  claimGroups: string;
  claimPreferredUsername: string;
  clientId: string;
  clientSecret: string;
  displayName: string;
  getUserInfo: boolean;
  insecureSkipEmailVerified: boolean;
  issuer: string;
  scopes: string;
  userIdKey: string;
  userNameKey: string;
}

function toModel(idp: Idp | null, orgName: string): IdpModel {
  const s = idp?.settings;
  return {
    claimEmail: s?.claimMapping.email ?? '',
    claimGroups: s?.claimMapping.groups ?? '',
    claimPreferredUsername:
      s?.claimMapping.preferredUsername ?? '',
    clientId: s?.clientId ?? '',
    clientSecret: '',
    displayName: idp?.displayName ?? orgName,
    getUserInfo: s?.getUserInfo ?? false,
    insecureSkipEmailVerified:
      s?.insecureSkipEmailVerified ?? false,
    issuer: s?.issuer ?? '',
    scopes: (s?.scopes ?? ['openid', 'profile', 'email']).join(
      ' ',
    ),
    userIdKey: s?.userIdKey ?? '',
    userNameKey: s?.userNameKey ?? '',
  };
}

const blankToNull = (v: string): null | string =>
  v.trim() || null;

@Component({
  imports: [
    ConfirmButton,
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
  ],
  selector: 'app-org-idp',
  styleUrl: './org-idp.scss',
  templateUrl: './org-idp.html',
})
export class OrgIdpPage {
  protected readonly copied = signal('');
  protected readonly ctx = inject(OrgContext);
  protected readonly status = resource({
    loader: ({ params }) => this.api.getIdp(params),
    params: () => this.ctx.current().slug,
  });
  protected readonly idp = computed(
    () => this.status.value()?.idp ?? null,
  );
  private readonly model = linkedSignal(() =>
    toModel(this.idp(), this.ctx.current().name),
  );
  protected readonly idpForm = form(
    this.model,
    (path) => {
      required(path.displayName, {
        message: $localize`:@@idpDisplayNameRequired:Enter a name for the sign-in button.`,
      });
      maxLength(path.displayName, 80, {
        message: $localize`:@@idpDisplayNameLong:The name must be 80 characters or fewer.`,
      });
      required(path.issuer, {
        message: $localize`:@@idpIssuerRequired:Enter the issuer URL.`,
      });
      pattern(path.issuer, /^https?:\/\/[^\s/?#]+[^\s?#]*$/i, {
        message: $localize`:@@idpIssuerInvalid:Enter a URL that starts with https://.`,
      });
      required(path.clientId, {
        message: $localize`:@@idpClientIdRequired:Enter the client ID.`,
      });
      maxLength(path.clientId, 500, {
        message: $localize`:@@idpClientIdLong:The client ID must be 500 characters or fewer.`,
      });
      validate(path.clientSecret, ({ value }) =>
        !value().trim() && !this.idp()?.hasClientSecret
          ? {
              kind: 'required',
              message: $localize`:@@idpSecretRequired:Enter the client secret.`,
            }
          : undefined,
      );
      maxLength(path.clientSecret, 2000, {
        message: $localize`:@@idpSecretLong:The client secret must be 2000 characters or fewer.`,
      });
      required(path.scopes, {
        message: $localize`:@@idpScopesRequired:Enter at least the openid scope.`,
      });
      pattern(path.scopes, SCOPES, {
        message: $localize`:@@idpScopesInvalid:Separate scopes with spaces; quotes and backslashes aren't allowed.`,
      });
      const claimMessage = $localize`:@@idpClaimInvalid:Enter a claim name using letters, numbers, _, :, . or -.`;
      for (const claim of [
        path.claimEmail,
        path.claimGroups,
        path.claimPreferredUsername,
        path.userIdKey,
        path.userNameKey,
      ]) {
        pattern(claim, CLAIM, { message: claimMessage });
      }
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.message.set('');
          const v = field().value();
          try {
            const idp = await this.api.putIdp(
              this.ctx.current().slug,
              {
                clientSecret: blankToNull(v.clientSecret),
                displayName: v.displayName.trim(),
                settings: {
                  claimMapping: {
                    email: blankToNull(v.claimEmail),
                    groups: blankToNull(v.claimGroups),
                    preferredUsername: blankToNull(
                      v.claimPreferredUsername,
                    ),
                  },
                  clientId: v.clientId.trim(),
                  getUserInfo: v.getUserInfo,
                  insecureSkipEmailVerified:
                    v.insecureSkipEmailVerified,
                  issuer: v.issuer.trim(),
                  scopes: v.scopes.trim().split(/\s+/),
                  userIdKey: blankToNull(v.userIdKey),
                  userNameKey: blankToNull(v.userNameKey),
                },
                type: 'oidc',
              },
            );
            this.summary()?.hide();
            this.status.set({
              idp,
              redirectUri: idp.redirectUri,
            });
            this.message.set(
              $localize`:@@idpSaved:Sign-in settings saved. Employees can now sign in with ${idp.displayName}:displayName:.`,
            );
            return undefined;
          } catch (error: unknown) {
            this.summary()?.show();
            return {
              fieldTree: field,
              kind: 'server',
              message: apiErrorMessage(error),
            };
          }
        },
        onInvalid: () => {
          this.summary()?.show();
        },
      },
    },
  );
  protected readonly lastTest =
    linkedSignal<IdpTestResult | null>(
      () => this.idp()?.lastTest ?? null,
    );
  protected readonly loadError = computed(() =>
    this.status.error()
      ? apiErrorMessage(this.status.error())
      : null,
  );
  protected readonly message = signal('');
  protected readonly redirectUri = computed(
    () => this.status.value()?.redirectUri ?? '',
  );
  protected readonly testing = signal(false);
  private readonly api = inject(AdminApi);
  private readonly summary = viewChild(ErrorSummary);

  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgIdpTitle:Workplace sign-in – ${this.ctx.current().name}:orgName:`,
    );
  }

  protected async copyRedirect(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.redirectUri());
      this.copied.set(
        $localize`:@@idpCopied:Redirect URL copied to the clipboard.`,
      );
    } catch {
      this.copied.set(
        $localize`:@@idpCopyFailed:Couldn't copy. Select the URL and copy it manually.`,
      );
    }
  }

  protected async remove(): Promise<void> {
    this.message.set('');
    try {
      await this.api.deleteIdp(this.ctx.current().slug);
      this.status.reload();
      this.message.set(
        $localize`:@@idpRemoved:Workplace sign-in removed.`,
      );
    } catch (error: unknown) {
      this.message.set(apiErrorMessage(error));
    }
  }

  protected async test(): Promise<void> {
    const issuer = this.idpForm.issuer();
    issuer.markAsTouched();
    if (issuer.invalid()) {
      issuer.focusBoundControl();
      return;
    }
    this.testing.set(true);
    this.lastTest.set(null);
    try {
      this.lastTest.set(
        await this.api.testIdp(
          this.ctx.current().slug,
          issuer.value().trim(),
        ),
      );
    } catch (error: unknown) {
      this.lastTest.set({
        at: new Date().toISOString(),
        details: null,
        message: apiErrorMessage(error),
        ok: false,
      });
    } finally {
      this.testing.set(false);
    }
  }
}
