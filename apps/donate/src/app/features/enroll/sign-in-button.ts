import {
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { type OrgSignIn } from '@donate/shared/auth';

import { AuthService } from '../../core/auth/auth.service';

/**
 * Starts the workplace sign-in for an organization. With `href`, it
 * renders a link (so server-rendered pages work before hydration);
 * otherwise a button.
 */
@Component({
  selector: 'app-sign-in-button',
  template: `
    @if (href(); as href) {
      <a
        class="button"
        [attr.aria-disabled]="pending() || null"
        [class.button--accent]="accent()"
        [href]="href"
        (click)="start($event)"
        >{{ label() }}</a
      >
    } @else {
      <button
        class="button"
        type="button"
        [class.button--accent]="accent()"
        [disabled]="pending()"
        (click)="start($event)"
      >
        {{ label() }}
      </button>
    }
    @if (error()) {
      <p
        class="field__error"
        role="alert"
        i18n="@@employeeSignInFailed"
      >
        We couldn't start sign-in. Check your connection and try
        again.
      </p>
    }
  `,
})
export class SignInButton {
  readonly accent = input(true);
  readonly href = input<null | string>(null);
  readonly returnTo = input.required<string>();
  readonly signIn = input.required<OrgSignIn>();
  protected readonly error = signal(false);
  protected readonly label = computed(() =>
    signInLabel(this.signIn()),
  );
  protected readonly pending = signal(false);
  private readonly auth = inject(AuthService);

  protected async start(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pending()) return;
    this.pending.set(true);
    this.error.set(false);
    try {
      await this.auth.signIn(
        this.signIn().connectorId,
        this.returnTo(),
      );
    } catch (error: unknown) {
      console.error('Unable to start sign-in', error);
      this.error.set(true);
      this.pending.set(false);
    }
  }
}

export function signInLabel(signIn: OrgSignIn): string {
  return (
    signIn.label ??
    $localize`:@@employeeSignInDefault:Sign in with ${signIn.displayName}:providerName:`
  );
}
