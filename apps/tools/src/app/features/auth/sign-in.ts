import {
  Component,
  computed,
  inject,
  input,
} from '@angular/core';

import { AuthService } from '../../core/auth/auth.service';
import { safeReturnTo } from '../../core/auth/return-to';
import { pageTitle } from '../../page-title';

@Component({
  selector: 'app-sign-in',
  template: `
    <div class="container stack page">
      <h1>Sign in</h1>
      @if (auth.sessionExpired()) {
        <p role="alert">
          Your session has expired. Sign in again to continue.
        </p>
      }
      @switch (error()) {
        @case ('no-access') {
          <p role="alert">
            You're signed in, but your account doesn't have
            access to these tools. Ask an administrator to add
            you.
          </p>
        }
        @case ('unavailable') {
          <p role="alert">
            We couldn't check your access right now. Try again in
            a moment.
          </p>
        }
      }
      <p>Use your United Way work account.</p>
      <p>
        <button class="button" type="button" (click)="signIn()">
          Sign in
        </button>
      </p>
    </div>
  `,
})
export class SignInPage {
  readonly error = input<string>();
  readonly returnTo = input<string>();
  protected readonly auth = inject(AuthService);
  private readonly target = computed(() =>
    safeReturnTo(this.returnTo(), '/'),
  );

  constructor() {
    pageTitle('Sign in');
  }

  protected signIn(): Promise<void> {
    return this.auth.signIn(this.target());
  }
}
