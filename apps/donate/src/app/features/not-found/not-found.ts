import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { injectResponseStatus } from '../../core/http-status';
import { SeoService } from '../../core/seo.service';

@Component({
  imports: [RouterLink],
  selector: 'app-not-found',
  template: `
    <div class="container">
      <h1 i18n="@@notFoundTitle">Page not found</h1>
      <p i18n="@@notFoundBody">
        We couldn't find that page. If you followed a link from
        your employer, check that it is complete or contact your
        HR team.
      </p>
      <a routerLink="/" i18n="@@notFoundHome"
        >Go to the home page</a
      >
    </div>
  `,
})
export class NotFound {
  constructor() {
    injectResponseStatus()(404);
    inject(SeoService).update({
      noindex: true,
      path: inject(Router).url,
      title: $localize`:@@notFoundPageTitle:Page not found`,
    });
  }
}
