import { Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SeoService } from '../../core/seo.service';

/** Placeholder until enrollment ships in Phase 3. */
@Component({
  imports: [RouterLink],
  selector: 'app-enroll',
  template: `
    <div class="container">
      <h1 i18n="@@enrollComingSoonTitle">
        Enrollment is coming soon
      </h1>
      <p i18n="@@enrollComingSoonBody">
        Online payroll pledges for your organization will open
        here shortly.
      </p>
      <a [routerLink]="['/', slug()]" i18n="@@enrollBack">
        Back to your organization's giving page
      </a>
    </div>
  `,
})
export class EnrollPage {
  readonly slug = input.required<string>();

  constructor() {
    const seo = inject(SeoService);
    effect(() => {
      seo.update({
        noindex: true,
        path: `/${this.slug()}/enroll`,
        title: $localize`:@@enrollPageTitle:Enroll`,
      });
    });
  }
}
