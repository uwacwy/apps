import type {
  OidcClient,
  OidcConfiguration,
} from '@axa-fr/oidc-client';
import type { AuthConfig, Me } from '@donate/shared/auth';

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
 * Browser-side OIDC session (authorization code + PKCE against Dex).
 *
 * Tokens never reach application code: `@axa-fr/oidc-client` runs the
 * token exchange inside a service worker, hands the page placeholder
 * strings, and swaps in real tokens only on requests to trusted
 * origins (see `/OidcTrustedDomains.js`). The library is loaded on
 * demand so public, server-rendered pages don't pay for it.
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

  /** Completes the redirect from Dex; returns the path to resume. */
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

  /**
   * Loads `/api/me` (which also records the sign-in). Returns null and
   * ends the local session when the API no longer accepts it.
   */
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

  /**
   * Redirects to Dex. `connectorId` skips Dex's chooser and goes
   * straight to the organization's (or staff) sign-in page.
   */
  async signIn(
    connectorId: string,
    returnTo: string,
  ): Promise<void> {
    const client = await this.getClient();
    await client.loginAsync(safeReturnTo(returnTo), {
      connector_id: connectorId,
    });
  }

  /**
   * Ends the session in this browser. Dex has no end-session endpoint,
   * so there is no identity-provider round trip.
   */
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
    const origin = window.location.origin;
    const configuration: OidcConfiguration = {
      authority: config.issuer,
      client_id: config.clientId,
      redirect_uri: origin + SIGN_IN_CALLBACK_PATH,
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
