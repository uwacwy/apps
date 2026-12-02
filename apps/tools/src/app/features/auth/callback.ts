import {
  afterNextRender,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { pageTitle } from '../../page-title';

/** Redirect target after signing in with the identity provider. */
@Component({
  imports: [RouterLink],
  selector: 'app-auth-callback',
  template: `
    <div class="container stack page">
      @if (failed()) {
        <h1>We couldn't sign you in</h1>
        <p role="alert">
          The sign-in did not complete. It may have expired or
          been cancelled. Try again.
        </p>
        <p><a routerLink="/sign-in">Go to sign in</a></p>
      } @else {
        <h1>Signing you in…</h1>
        <p role="status">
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
    pageTitle('Signing in');
    afterNextRender(() => {
      auth.completeSignIn().then(
        (returnTo) =>
          router.navigateByUrl(returnTo, { replaceUrl: true }),
        (error: unknown) => {
          console.error('Sign-in callback failed', error);
          this.failed.set(true);
        },
      );
    });
  }
}
