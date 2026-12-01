import { Component, computed, inject } from '@angular/core';

import { orgAdminScope } from '../../../api/admin-api';
import { adminTitle } from '../admin-page';
import { OrgContext } from '../orgs/org-context';
import { AdminsList } from './admins-list';

@Component({
  imports: [AdminsList],
  selector: 'app-org-admins',
  template: `
    <h1 i18n="@@orgAdminsHeading">Administrators</h1>
    <p i18n="@@orgAdminsIntro">
      Administrators can edit this organization's giving page,
      logo, colors and workplace sign-in.
    </p>
    <app-admins-list [scope]="scope()" />
  `,
})
export class OrgAdminsPage {
  private readonly ctx = inject(OrgContext);
  protected readonly scope = computed(() =>
    orgAdminScope(this.ctx.current().slug),
  );

  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgAdminsTitle:Administrators – ${this.ctx.current().name}:orgName:`,
    );
  }
}
