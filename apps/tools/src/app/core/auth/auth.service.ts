import type {
  OidcClient,
  OidcConfiguration,
} from '@axa-fr/oidc-client';
import type { AuthConfig, Me } from '@tools/shared/auth';

import { isPlatformBrowser } from '@angular/common';
import {
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../../api/api-client';
import { apiErrorStatus } from '../../api/api-error';
import { safeReturnTo } from './return-to';

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out';

export const SIGN_IN_CALLBACK_PATH = '/auth/callback';

/**
 * Browser-side OIDC session (authorization code + PKCE). Tokens stay
 * inside the `@axa-fr/oidc-client` service worker, which swaps in the
 * real token on requests to this site's `/api`.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  /** The signed-in user, once `/api/me` has been loaded. */
  readonly me = signal<Me | null>(null);
  /** True after the API rejected the session (e.g. it expired). */
  readonly sessionExpired = signal(false);
  readonly status = signal<AuthStatus>('loading');
  private readonly api = inject(ApiClient);
  private readonly browser = isPlatformBrowser(
    inject(PLATFORM_ID),
  );
  private client: null | Promise<OidcClient> = null;
  private config: null | Promise<AuthConfig> = null;
  private initialized: null | Promise<AuthStatus> = null;
  private loadedClient: null | OidcClient = null;

  /** Placeholder bearer token for API calls, or null if signed out. */
  async accessToken(): Promise<null | string> {
    const client = this.loadedClient;
    if (!client || this.status() !== 'signed-in') return null;
    const { isTokensValid, tokens } =
      await client.getValidTokenAsync();
    return isTokensValid ? tokens.accessToken : null;
  }

  /** Completes the redirect from the IdP; returns the path to resume. */
  async completeSignIn(): Promise<string> {
    const client = await this.getClient();
    const { callbackPath } = await client.loginCallbackAsync();
    this.sessionExpired.set(false);
    this.status.set('signed-in');
    this.initialized = Promise.resolve(this.status());
    return safeReturnTo(callbackPath);
  }

  getConfig(): Promise<AuthConfig> {
    this.config ??= firstValueFrom(this.api.getAuthConfig());
    return this.config;
  }

  /** Called when the API answers 401 to an authenticated request. */
  async handleUnauthorized(): Promise<void> {
    if (this.status() !== 'signed-in') return;
    this.sessionExpired.set(true);
    await this.clearSession();
  }

  /** Loads `/api/me`; returns null when the session is not accepted. */
  async loadMe(): Promise<Me | null> {
    if ((await this.ready()) !== 'signed-in') return null;
    try {
      const me = await firstValueFrom(this.api.getMe());
      this.me.set(me);
      return me;
    } catch (error: unknown) {
      if (apiErrorStatus(error) === 401) {
        await this.handleUnauthorized();
        return null;
      }
      throw error;
    }
  }

  /** Restores any existing session. Safe to call repeatedly. */
  ready(): Promise<AuthStatus> {
    if (!this.browser) return Promise.resolve('signed-out');
    this.initialized ??= this.restore();
    return this.initialized;
  }

  async signIn(returnTo: string): Promise<void> {
    const client = await this.getClient();
    await client.loginAsync(safeReturnTo(returnTo));
  }

  async signOut(): Promise<void> {
    await this.clearSession();
  }

  private async clearSession(): Promise<void> {
    const client = this.loadedClient;
    this.me.set(null);
    this.status.set('signed-out');
    this.initialized = Promise.resolve('signed-out');
    if (client) await client.clearSessionAsync();
  }

  private async createClient(): Promise<OidcClient> {
    const [{ OidcClient }, config] = await Promise.all([
      import('@axa-fr/oidc-client'),
      this.getConfig(),
    ]);
    const configuration: OidcConfiguration = {
      authority: config.issuer,
      client_id: config.clientId,
      redirect_uri:
        window.location.origin + SIGN_IN_CALLBACK_PATH,
      scope: config.scope,
      service_worker_only: true,
      service_worker_relative_url: '/OidcServiceWorker.js',
    };
    const client = OidcClient.getOrCreate(() => fetch)(
      configuration,
    );
    this.loadedClient = client;
    return client;
  }

  private getClient(): Promise<OidcClient> {
    if (!this.browser) {
      return Promise.reject(
        new Error('Sign-in is only available in the browser.'),
      );
    }
    this.client ??= this.createClient();
    return this.client;
  }

  private async restore(): Promise<AuthStatus> {
    try {
      const client = await this.getClient();
      const restored =
        await client.tryKeepExistingSessionAsync();
      this.status.set(restored ? 'signed-in' : 'signed-out');
    } catch (error: unknown) {
      console.error('Unable to restore the session', error);
      this.status.set('signed-out');
    }
    return this.status();
  }
}
