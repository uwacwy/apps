import { Component } from '@angular/core';

import { platformScope } from '../../../api/admin-api';
import { adminTitle } from '../admin-page';
import { AdminsList } from './admins-list';

@Component({
  imports: [AdminsList],
  selector: 'app-platform-admins',
  template: `
    <h1 i18n="@@platformAdminsHeading">
      Platform administrators
    </h1>
    <p i18n="@@platformAdminsIntro">
      Platform administrators manage every organization and the
      site's branding.
    </p>
    <app-admins-list [scope]="scope" />
  `,
})
export class PlatformAdminsPage {
  protected readonly scope = platformScope;

  constructor() {
    adminTitle(
      () =>
        $localize`:@@platformAdminsTitle:Platform administrators`,
    );
  }
}
