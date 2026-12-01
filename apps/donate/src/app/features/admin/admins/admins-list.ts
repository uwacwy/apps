import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  email,
  form,
  FormField,
  FormRoot,
  required,
  type TreeValidationResult,
} from '@angular/forms/signals';

import {
  AdminApi,
  type AdminScope,
} from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { ConfirmButton } from '../../../ui/confirm-button';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';

/**
 * Lists the administrators and pending invitations for a scope (an
 * organization or the platform) and lets them be invited or removed.
 */
@Component({
  imports: [
    ConfirmButton,
    DatePipe,
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
  ],
  selector: 'app-admins-list',
  template: `
    @if (admins.isLoading() && !admins.hasValue()) {
      <p role="status" i18n="@@adminsLoading">
        Loading administrators…
      </p>
    } @else if (loadError(); as error) {
      <p class="field__error" role="alert">{{ error }}</p>
    } @else if (admins.value(); as list) {
      <table class="data-table">
        <caption i18n="@@adminsMembersCaption">
          Administrators
        </caption>
        <thead>
          <tr>
            <th scope="col" i18n="@@adminsName">Name</th>
            <th scope="col" i18n="@@adminsEmail">Email</th>
            <th scope="col" i18n="@@adminsSince">Since</th>
            <th scope="col">
              <span
                class="visually-hidden"
                i18n="@@adminsActions"
                >Actions</span
              >
            </th>
          </tr>
        </thead>
        <tbody>
          @for (member of list.members; track member.id) {
            <tr>
              <th scope="row">{{ member.name ?? '—' }}</th>
              <td>{{ member.email ?? '—' }}</td>
              <td>
                {{ member.createdAt | date: 'mediumDate' }}
              </td>
              <td>
                <app-confirm-button
                  confirmLabel="Remove"
                  i18n-confirmLabel="@@adminsRemoveConfirm"
                  message="They will lose administrator access immediately."
                  i18n-message="@@adminsRemoveMessage"
                  [danger]="true"
                  [title]="
                    removeTitle(member.name ?? member.email)
                  "
                  (confirmed)="removeMember(member.id)"
                >
                  <span i18n="@@adminsRemove">Remove</span>
                  <span class="visually-hidden">
                    {{ member.name ?? member.email }}</span
                  >
                </app-confirm-button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4" i18n="@@adminsNone">
                No one has signed in as an administrator yet.
              </td>
            </tr>
          }
        </tbody>
      </table>

      @if (list.invites.length) {
        <table class="data-table">
          <caption i18n="@@adminsInvitesCaption">
            Pending invitations
          </caption>
          <thead>
            <tr>
              <th scope="col" i18n="@@adminsEmail">Email</th>
              <th scope="col" i18n="@@adminsInvited">Invited</th>
              <th scope="col">
                <span
                  class="visually-hidden"
                  i18n="@@adminsActions"
                  >Actions</span
                >
              </th>
            </tr>
          </thead>
          <tbody>
            @for (invite of list.invites; track invite.id) {
              <tr>
                <th scope="row">{{ invite.email }}</th>
                <td>
                  {{ invite.createdAt | date: 'mediumDate' }}
                </td>
                <td>
                  <button
                    class="button button--secondary"
                    type="button"
                    (click)="revoke(invite.id, invite.email)"
                  >
                    <span i18n="@@adminsRevoke"
                      >Cancel invitation</span
                    >
                    <span class="visually-hidden">
                      {{ invite.email }}</span
                    >
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    }

    <h2 i18n="@@adminsInviteHeading">Invite an administrator</h2>
    <p i18n="@@adminsInviteIntro">
      They get access the first time they sign in with this email
      address.
    </p>
    <app-error-summary [form]="inviteForm" />
    <form [formRoot]="inviteForm">
      <div class="field">
        <label
          class="field__label"
          for="invite-email"
          i18n="@@adminsInviteEmail"
          >Email address</label
        >
        <app-field-errors
          [field]="inviteForm.email"
          for="invite-email"
        />
        <input
          autocomplete="off"
          class="field__control"
          id="invite-email"
          spellcheck="false"
          type="email"
          [appFieldA11y]="inviteForm.email"
          [formField]="inviteForm.email"
        />
      </div>
      <div class="actions">
        <button
          class="button"
          type="submit"
          [disabled]="inviteForm().submitting()"
          i18n="@@adminsInviteSubmit"
        >
          Send invitation
        </button>
      </div>
    </form>
    <p class="status-message" role="status">{{ status() }}</p>
  `,
})
export class AdminsList {
  readonly scope = input.required<AdminScope>();
  protected readonly admins = resource({
    loader: ({ params }) => this.api.listAdmins(params),
    params: () => this.scope(),
  });
  private readonly model = signal({ email: '' });
  protected readonly inviteForm = form(
    this.model,
    (path) => {
      required(path.email, {
        message: $localize`:@@adminsEmailRequired:Enter an email address.`,
      });
      email(path.email, {
        message: $localize`:@@adminsEmailInvalid:Enter an email address like name@example.org.`,
      });
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.status.set('');
          const address = field.email().value().trim();
          try {
            await this.api.invite(this.scope(), address);
            this.summary().hide();
            field.email().value.set('');
            field().reset();
            this.admins.reload();
            this.status.set(
              $localize`:@@adminsInviteSaved:Invitation saved for ${address}:email:.`,
            );
            return undefined;
          } catch (error: unknown) {
            this.summary().show();
            return {
              fieldTree: field.email,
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
  protected readonly loadError = computed(() =>
    this.admins.error()
      ? apiErrorMessage(this.admins.error())
      : null,
  );
  protected readonly status = signal('');
  private readonly api = inject(AdminApi);
  private readonly summary = viewChild.required(ErrorSummary);

  protected async removeMember(id: string): Promise<void> {
    await this.run(
      () => this.api.removeMember(this.scope(), id),
      $localize`:@@adminsRemoved:Administrator removed.`,
    );
  }

  protected removeTitle(name: null | string): string {
    const who =
      name ?? $localize`:@@adminsThisPerson:this person`;
    return $localize`:@@adminsRemoveTitle:Remove ${who}:name: as an administrator?`;
  }

  protected async revoke(
    id: string,
    address: string,
  ): Promise<void> {
    await this.run(
      () => this.api.removeInvite(this.scope(), id),
      $localize`:@@adminsRevoked:Invitation for ${address}:email: cancelled.`,
    );
  }

  private async run(
    action: () => Promise<void>,
    done: string,
  ): Promise<void> {
    this.status.set('');
    try {
      await action();
      this.admins.reload();
      this.status.set(done);
    } catch (error: unknown) {
      this.status.set(apiErrorMessage(error));
    }
  }
}
