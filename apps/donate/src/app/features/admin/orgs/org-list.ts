import { Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { adminTitle, ORG_STATUS_LABELS } from '../admin-page';

@Component({
  imports: [RouterLink],
  selector: 'app-org-list',
  template: `
    <h1 i18n="@@orgListHeading">Organizations</h1>
    @if (me()?.isPlatformAdmin) {
      <p>
        <a
          class="button"
          routerLink="/admin/orgs/new"
          i18n="@@orgListAdd"
          >Add an organization</a
        >
      </p>
    }
    @if (orgs.isLoading()) {
      <p role="status" i18n="@@orgListLoading">
        Loading organizations…
      </p>
    } @else if (orgs.error()) {
      <p class="field__error" role="alert">
        {{ errorMessage() }}
      </p>
    } @else if (orgs.value(); as list) {
      @if (list.length) {
        <table class="data-table">
          <caption
            class="visually-hidden"
            i18n="@@orgListCaption"
          >
            Organizations you manage
          </caption>
          <thead>
            <tr>
              <th scope="col" i18n="@@orgListName">Name</th>
              <th scope="col" i18n="@@orgListAddress">
                Web address
              </th>
              <th scope="col" i18n="@@orgListStatus">Status</th>
            </tr>
          </thead>
          <tbody>
            @for (org of list; track org.id) {
              <tr>
                <th scope="row">
                  <a [routerLink]="['/admin/orgs', org.slug]">{{
                    org.name
                  }}</a>
                </th>
                <td>/{{ org.slug }}</td>
                <td>{{ statusLabels[org.status] }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p i18n="@@orgListEmpty">
          There are no organizations yet.
        </p>
      }
    }
  `,
})
export class OrgListPage {
  protected readonly me = inject(AuthService).me;
  protected readonly orgs = resource({
    loader: () => this.api.listOrgs(),
  });
  protected readonly statusLabels = ORG_STATUS_LABELS;
  private readonly api = inject(AdminApi);

  constructor() {
    adminTitle(() => $localize`:@@orgListTitle:Organizations`);
  }

  protected errorMessage(): string {
    return apiErrorMessage(this.orgs.error());
  }
}
