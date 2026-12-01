import {
  afterNextRender,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { SeoService } from '../../core/seo.service';

/** Redirect target after signing in with Dex. */
@Component({
  imports: [RouterLink],
  selector: 'app-auth-callback',
  template: `
    <div class="container stack page">
      @if (failed()) {
        <h1 i18n="@@authCallbackFailedTitle">
          We couldn't sign you in
        </h1>
        <p role="alert" i18n="@@authCallbackFailedBody">
          The sign-in did not complete. It may have expired or
          been cancelled. Return to the page you started from and
          try again.
        </p>
        <p>
          <a routerLink="/" i18n="@@authCallbackHome">
            Go to the home page
          </a>
        </p>
      } @else {
        <h1 i18n="@@authCallbackTitle">Signing you in…</h1>
        <p role="status" i18n="@@authCallbackStatus">
          Please wait while we finish signing you in.
        </p>
      }
    </div>
  `,
})
export class AuthCallbackPage {
  protected readonly failed = signal(false);

  constructor() {
    const auth = inject(AuthService);
    const router = inject(Router);
    inject(SeoService).update({
      noindex: true,
      path: '/auth/callback',
      title: $localize`:@@authCallbackPageTitle:Signing in`,
    });
    afterNextRender(() => {
      auth.completeSignIn().then(
        (returnTo) =>
          router.navigateByUrl(returnTo, {
            replaceUrl: true,
          }),
        (error: unknown) => {
          console.error('Sign-in callback failed', error);
          this.failed.set(true);
        },
      );
    });
  }
}
