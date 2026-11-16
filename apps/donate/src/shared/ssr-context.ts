import type { PublicBrand } from './brand';
import type { OrgLanding } from './org';

/**
 * Passed by the Fastify server to `AngularNodeAppEngine.handle()` and read in
 * Angular through the `REQUEST_CONTEXT` token. Lets SSR use server services
 * directly instead of making HTTP calls back to itself.
 */
export interface SsrRequestContext {
  brand: PublicBrand;
  getOrgLanding(slug: string): Promise<null | OrgLanding>;
}

export function isSsrRequestContext(
  value: unknown,
): value is SsrRequestContext {
  return (
    typeof value === 'object' &&
    value !== null &&
    'brand' in value &&
    'getOrgLanding' in value
  );
}
