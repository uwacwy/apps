import type { Role } from '@tools/shared/auth';

import type { OidcConfig } from '../config';
import type { Identity } from './token-verifier';

/**
 * Admin and editor come from role/group claims (Azure AD app roles or
 * groups) and, for development, from email allow-lists. Admin wins.
 */
export function resolveRole(
  identity: Identity,
  oidc: Pick<
    OidcConfig,
    'adminRoles' | 'editorRoles' | 'emailAdmins' | 'emailEditors'
  >,
): null | Role {
  const has = (wanted: string[]) =>
    identity.roles.some((r) => wanted.includes(r));
  const email = identity.email;
  if (
    has(oidc.adminRoles) ||
    (email && oidc.emailAdmins.includes(email))
  ) {
    return 'admin';
  }
  if (
    has(oidc.editorRoles) ||
    (email && oidc.emailEditors.includes(email))
  ) {
    return 'editor';
  }
  return null;
}
