import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  type AdminInvite,
  adminInviteSchema,
  type AdminList,
  adminListSchema,
  type BrandSettings,
  brandSettingsSchema,
  type MarkdownPreview,
  markdownPreviewSchema,
} from '@donate/shared/admin';
import {
  type BrandConfig,
  type PublicBrand,
  publicBrandSchema,
} from '@donate/shared/brand';
import {
  type Idp,
  type IdpRequest,
  idpSchema,
  type IdpStatus,
  idpStatusSchema,
  type IdpTestResult,
  idpTestResultSchema,
} from '@donate/shared/idp';
import {
  type CreateOrgRequest,
  type Org,
  type OrgContent,
  type OrgContentRequest,
  orgContentSchema,
  orgListSchema,
  type OrgManifest,
  orgManifestSchema,
  orgSchema,
  type UpdateOrgRequest,
} from '@donate/shared/org';
import { firstValueFrom, map } from 'rxjs';

import { apiErrorStatus } from './api-error';

const ADMIN = '/api/admin';

/** Administrators of one organization, or of the whole platform. */
export interface AdminScope {
  readonly base: string;
}

export const platformScope: AdminScope = {
  base: `${ADMIN}/platform-admins`,
};

/**
 * Typed client for `/api/admin`. Every response is validated against
 * the shared zod schema; methods return promises for use from event
 * handlers and signal `resource()`s.
 */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  createOrg(body: CreateOrgRequest): Promise<Org> {
    return this.send('POST', `${ADMIN}/orgs`, orgSchema, body);
  }

  deleteIdp(slug: string): Promise<void> {
    return this.empty('DELETE', `${orgUrl(slug)}/idp`);
  }

  deleteLogo(slug: string): Promise<void> {
    return this.empty('DELETE', `${orgUrl(slug)}/logo`);
  }

  deletePlatformStyles(): Promise<void> {
    return this.empty('DELETE', `${ADMIN}/brand/styles`);
  }

  deleteStyles(slug: string): Promise<void> {
    return this.empty('DELETE', `${orgUrl(slug)}/styles`);
  }

  getBrand(): Promise<BrandSettings> {
    return this.send(
      'GET',
      `${ADMIN}/brand`,
      brandSettingsSchema,
    );
  }

  /** Resolves null when no content exists yet for the locale. */
  async getContent(
    slug: string,
    locale: string,
  ): Promise<null | OrgContent> {
    try {
      return await this.send(
        'GET',
        contentUrl(slug, locale),
        orgContentSchema,
      );
    } catch (error: unknown) {
      if (apiErrorStatus(error) === 404) return null;
      throw error;
    }
  }

  getIdp(slug: string): Promise<IdpStatus> {
    return this.send(
      'GET',
      `${orgUrl(slug)}/idp`,
      idpStatusSchema,
    );
  }

  getManifest(slug: string): Promise<OrgManifest> {
    return this.send(
      'GET',
      `${orgUrl(slug)}/manifest`,
      orgManifestSchema,
    );
  }

  getOrg(slug: string): Promise<Org> {
    return this.send('GET', orgUrl(slug), orgSchema);
  }

  /** Resolves null when the site uses the default theme. */
  getPlatformStyles(): Promise<null | string> {
    return this.text(`${ADMIN}/brand/styles`);
  }

  /** Resolves null when the organization uses the site theme. */
  getStyles(slug: string): Promise<null | string> {
    return this.text(`${orgUrl(slug)}/styles`);
  }

  invite(
    scope: AdminScope,
    email: string,
  ): Promise<AdminInvite> {
    return this.send(
      'POST',
      `${scope.base}/invites`,
      adminInviteSchema,
      { email },
    );
  }

  listAdmins(scope: AdminScope): Promise<AdminList> {
    return this.send('GET', scope.base, adminListSchema);
  }

  listOrgs(): Promise<Org[]> {
    return this.send('GET', `${ADMIN}/orgs`, orgListSchema);
  }

  previewMarkdown(markdown: string): Promise<MarkdownPreview> {
    return this.send(
      'POST',
      `${ADMIN}/preview/markdown`,
      markdownPreviewSchema,
      { markdown },
    );
  }

  putBrand(config: BrandConfig): Promise<BrandSettings> {
    return this.send(
      'PUT',
      `${ADMIN}/brand`,
      brandSettingsSchema,
      config,
    );
  }

  putContent(
    slug: string,
    locale: string,
    body: OrgContentRequest,
  ): Promise<OrgContent> {
    return this.send(
      'PUT',
      contentUrl(slug, locale),
      orgContentSchema,
      body,
    );
  }

  putIdp(slug: string, body: IdpRequest): Promise<Idp> {
    return this.send(
      'PUT',
      `${orgUrl(slug)}/idp`,
      idpSchema,
      body,
    );
  }

  putLogo(
    slug: string,
    file: Blob,
    alt: string,
  ): Promise<OrgManifest> {
    const body = new FormData();
    body.append('alt', alt);
    body.append('file', file);
    return this.send(
      'PUT',
      `${orgUrl(slug)}/logo`,
      orgManifestSchema,
      body,
    );
  }

  putPlatformStyles(css: string): Promise<PublicBrand> {
    return firstValueFrom(
      this.http
        .put<unknown>(`${ADMIN}/brand/styles`, css, {
          headers: { 'Content-Type': 'text/css' },
        })
        .pipe(map((value) => publicBrandSchema.parse(value))),
    );
  }

  putStyles(slug: string, css: string): Promise<OrgManifest> {
    return firstValueFrom(
      this.http
        .put<unknown>(`${orgUrl(slug)}/styles`, css, {
          headers: { 'Content-Type': 'text/css' },
        })
        .pipe(map((value) => orgManifestSchema.parse(value))),
    );
  }

  removeInvite(scope: AdminScope, id: string): Promise<void> {
    return this.empty(
      'DELETE',
      `${scope.base}/invites/${encodeURIComponent(id)}`,
    );
  }

  removeMember(scope: AdminScope, id: string): Promise<void> {
    return this.empty(
      'DELETE',
      `${scope.base}/${encodeURIComponent(id)}`,
    );
  }

  testIdp(slug: string, issuer: string): Promise<IdpTestResult> {
    return this.send(
      'POST',
      `${orgUrl(slug)}/idp/test`,
      idpTestResultSchema,
      { issuer },
    );
  }

  updateOrg(slug: string, body: UpdateOrgRequest): Promise<Org> {
    return this.send('PATCH', orgUrl(slug), orgSchema, body);
  }

  private async empty(
    method: string,
    url: string,
  ): Promise<void> {
    await firstValueFrom(
      this.http.request(method, url, { responseType: 'text' }),
    );
  }

  private send<T>(
    method: string,
    url: string,
    schema: ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    return firstValueFrom(
      this.http
        .request<unknown>(method, url, {
          body,
          responseType: 'json',
        })
        .pipe(map((value) => schema.parse(value))),
    );
  }

  /** GETs a text resource, resolving null on 404. */
  private async text(url: string): Promise<null | string> {
    try {
      return await firstValueFrom(
        this.http.get(url, { responseType: 'text' }),
      );
    } catch (error: unknown) {
      if (apiErrorStatus(error) === 404) return null;
      throw error;
    }
  }
}

export function orgAdminScope(slug: string): AdminScope {
  return { base: `${orgUrl(slug)}/admins` };
}

function contentUrl(slug: string, locale: string): string {
  return `${orgUrl(slug)}/content/${encodeURIComponent(locale)}`;
}

function orgUrl(slug: string): string {
  return `${ADMIN}/orgs/${encodeURIComponent(slug)}`;
}
