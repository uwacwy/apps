import type { Link } from '@urls/shared';
import type { StatusTone } from '@uwacwy/ui/status-indicator';

export const LINK_STATUS_LABELS: Record<StatusTone, string> = {
  error: 'Expired',
  inactive: 'Disabled',
  ok: 'Active',
  warning: 'Expiring',
};

/** Mirrors the redirect server: disabled or expired links don't resolve. */
export function linkStatus(
  link: Pick<Link, 'disabled' | 'expiresAt'>,
  now: number,
): StatusTone {
  if (link.disabled) {
    return 'inactive';
  }
  if (!link.expiresAt) {
    return 'ok';
  }
  return Date.parse(link.expiresAt) <= now ? 'error' : 'warning';
}
