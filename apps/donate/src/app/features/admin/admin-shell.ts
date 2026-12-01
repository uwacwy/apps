import {
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';

/** Layout for signed-in administrators. */
@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  selector: 'app-admin-shell',
  styleUrl: './admin.scss',
  template: `
    <div class="container admin">
      <div class="admin__bar">
        <nav
          class="admin__nav"
          aria-label="Administration"
          i18n-aria-label="@@adminNavLabel"
        >
          <ul>
            <li>
              <a
                routerLink="/admin"
                routerLinkActive="is-active"
                ariaCurrentWhenActive="page"
                [routerLinkActiveOptions]="{ exact: true }"
                i18n="@@adminNavOrgs"
                >Organizations</a
              >
            </li>
            @if (me()?.isPlatformAdmin) {
              <li>
                <a
                  routerLink="/admin/platform-admins"
                  routerLinkActive="is-active"
                  ariaCurrentWhenActive="page"
                  i18n="@@adminNavPlatformAdmins"
                  >Platform administrators</a
                >
              </li>
              <li>
                <a
                  routerLink="/admin/brand"
                  routerLinkActive="is-active"
                  ariaCurrentWhenActive="page"
                  [routerLinkActiveOptions]="{ exact: true }"
                  i18n="@@adminNavBrand"
                  >Site branding</a
                >
              </li>
              <li>
                <a
                  routerLink="/admin/brand/colors"
                  routerLinkActive="is-active"
                  ariaCurrentWhenActive="page"
                  i18n="@@adminNavPlatformTheme"
                  >Site colors</a
                >
              </li>
            }
          </ul>
        </nav>
        <div class="admin__user">
          <span i18n="@@adminSignedInAs"
            >Signed in as {{ userLabel() }}</span
          >
          <button
            class="button button--secondary"
            type="button"
            (click)="signOut()"
            i18n="@@adminSignOut"
          >
            Sign out
          </button>
        </div>
      </div>
      <router-outlet />
    </div>
  `,
})
export class AdminShell {
  private readonly auth = inject(AuthService);
  protected readonly me = this.auth.me;
  protected readonly userLabel = computed(() => {
    const user = this.me()?.user;
    return user?.name ?? user?.email ?? '';
  });
  private readonly router = inject(Router);

  constructor() {
    // Signing out, or an expired session, returns to the sign-in page.
    effect(() => {
      if (this.auth.status() === 'signed-out') {
        void this.router.navigate(['/admin/sign-in'], {
          queryParams: {
            returnTo: untracked(() => this.router.url),
          },
        });
      }
    });
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
  }
}
