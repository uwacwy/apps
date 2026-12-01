import {
  Component,
  computed,
  effect,
  inject,
  input,
  resource,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../../api/api-client';
import {
  apiErrorMessage,
  apiErrorStatus,
} from '../../api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { SeoService } from '../../core/seo.service';
import { SignInButton } from './sign-in-button';

/**
 * Employees land here after workplace sign-in. The pledge form ships
 * in Phase 3; for now this confirms who is signed in.
 */
@Component({
  imports: [RouterLink, SignInButton],
  selector: 'app-enroll',
  template: `
    <div class="container page">
      <h1 i18n="@@enrollHeading">Give through payroll</h1>

      @switch (auth.status()) {
        @case ('loading') {
          <p role="status" i18n="@@enrollCheckingSession">
            Checking your sign-in…
          </p>
        }
        @case ('signed-out') {
          @if (auth.sessionExpired()) {
            <p
              class="notice"
              role="status"
              i18n="@@enrollExpired"
            >
              Your session has ended. Sign in again to continue.
            </p>
          }
          @if (signIn.value(); as signIn) {
            <p i18n="@@enrollSignInIntro">
              Sign in with your work account so we can confirm
              you work at your organization.
            </p>
            <app-sign-in-button
              [returnTo]="path()"
              [signIn]="signIn"
            />
          } @else if (signIn.isLoading()) {
            <p role="status" i18n="@@enrollLoadingSignIn">
              Loading…
            </p>
          } @else if (signInError(); as message) {
            <p class="field__error" role="alert">
              {{ message }}
            </p>
          }
        }
        @case ('signed-in') {
          @if (session.value(); as session) {
            <p role="status">
              <span i18n="@@enrollSignedInAs">Signed in as</span>
              <strong>
                {{
                  session.user.name ?? session.user.email
                }}</strong
              >
              @if (session.user.name && session.user.email) {
                ({{ session.user.email }})
              }
            </p>
            <p i18n="@@enrollComingSoonBody">
              Online payroll pledges for
              {{ session.org.name }} will open here shortly.
            </p>
          } @else if (session.isLoading()) {
            <p role="status" i18n="@@enrollLoadingSession">
              Confirming your organization…
            </p>
          } @else if (wrongOrg()) {
            <p
              class="field__error"
              role="alert"
              i18n="@@enrollWrongOrg"
            >
              You're signed in with an account that doesn't
              belong to this organization. Sign out, then sign in
              with your work account.
            </p>
          } @else if (sessionError(); as message) {
            <p class="field__error" role="alert">
              {{ message }}
            </p>
          }
          <div class="actions">
            <button
              class="button button--secondary"
              type="button"
              (click)="auth.signOut()"
              i18n="@@enrollSignOut"
            >
              Sign out
            </button>
          </div>
        }
      }

      <p>
        <a [routerLink]="['/', slug()]" i18n="@@enrollBack">
          Back to your organization's giving page
        </a>
      </p>
    </div>
  `,
})
export class EnrollPage {
  readonly slug = input.required<string>();
  protected readonly auth = inject(AuthService);
  protected readonly path = computed(
    () => `/${this.slug()}/enroll`,
  );
  protected readonly session = resource({
    loader: ({ params }) =>
      firstValueFrom(this.api.getEmployeeSession(params)),
    params: () =>
      this.auth.status() === 'signed-in'
        ? this.slug()
        : undefined,
  });
  protected readonly sessionError = computed(() =>
    this.session.error()
      ? apiErrorMessage(this.session.error())
      : null,
  );
  protected readonly signIn = resource({
    loader: ({ params }) =>
      firstValueFrom(this.api.getOrgSignIn(params)),
    params: () =>
      this.auth.status() === 'signed-out'
        ? this.slug()
        : undefined,
  });
  protected readonly signInError = computed(() => {
    const error = this.signIn.error();
    if (!error) return null;
    return apiErrorStatus(error) === 404
      ? $localize`:@@enrollNoSignIn:Online sign-in isn't available for this organization yet.`
      : apiErrorMessage(error);
  });
  protected readonly wrongOrg = computed(
    () => apiErrorStatus(this.session.error()) === 403,
  );
  private readonly api = inject(ApiClient);

  constructor() {
    void this.auth.ready();
    const seo = inject(SeoService);
    effect(() => {
      seo.update({
        noindex: true,
        path: this.path(),
        title: $localize`:@@enrollPageTitle:Enroll`,
      });
    });
  }
}
