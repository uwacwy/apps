import { Component, computed, inject } from '@angular/core';
import {
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { apiErrorMessage } from '../../../api/api-error';
import { OrgContext } from './org-context';

/** Breadcrumbs, organization name and section navigation. */
@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  providers: [OrgContext],
  selector: 'app-org-shell',
  styleUrl: './org-shell.scss',
  template: `
    <nav
      class="breadcrumbs"
      aria-label="Breadcrumb"
      i18n-aria-label="@@breadcrumbLabel"
    >
      <ol>
        <li>
          <a routerLink="/admin" i18n="@@breadcrumbOrgs"
            >Organizations</a
          >
        </li>
        <li>
          <span aria-current="location">{{ name() }}</span>
        </li>
      </ol>
    </nav>
    @if (ctx.org.error()) {
      <h1 i18n="@@orgShellErrorHeading">
        Organization unavailable
      </h1>
      <p role="alert">{{ errorMessage() }}</p>
    } @else {
      <p class="org-shell__eyebrow" i18n="@@orgShellEyebrow">
        Organization settings
      </p>
      <p class="org-shell__name">{{ name() }}</p>
      <nav
        class="subnav"
        aria-label="Organization settings"
        i18n-aria-label="@@orgShellNavLabel"
      >
        <ul>
          @for (link of links; track link.path) {
            <li>
              <a
                ariaCurrentWhenActive="page"
                routerLinkActive="is-active"
                [routerLink]="link.path"
                [routerLinkActiveOptions]="{ exact: true }"
                >{{ link.label }}</a
              >
            </li>
          }
        </ul>
      </nav>
      @if (ctx.org.hasValue()) {
        <router-outlet />
      } @else {
        <p role="status" i18n="@@orgShellLoading">
          Loading organization…
        </p>
      }
    }
  `,
})
export class OrgShell {
  protected readonly ctx = inject(OrgContext);
  protected readonly links = [
    { label: $localize`:@@orgNavDetails:Details`, path: './' },
    {
      label: $localize`:@@orgNavContent:Page content`,
      path: 'content',
    },
    { label: $localize`:@@orgNavLogo:Logo`, path: 'logo' },
    { label: $localize`:@@orgNavTheme:Colors`, path: 'theme' },
    {
      label: $localize`:@@orgNavSignIn:Workplace sign-in`,
      path: 'sign-in',
    },
    {
      label: $localize`:@@orgNavAdmins:Administrators`,
      path: 'admins',
    },
  ];
  protected readonly name = computed(() =>
    this.ctx.org.hasValue()
      ? this.ctx.org.value().name
      : this.ctx.slug(),
  );

  protected errorMessage(): string {
    return apiErrorMessage(this.ctx.org.error());
  }
}
