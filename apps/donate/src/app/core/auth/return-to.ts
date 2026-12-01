/**
 * Accepts only same-origin, root-relative paths so a crafted
 * `returnTo` cannot send users to another site after sign-in.
 */
export function safeReturnTo(
  value: null | string | undefined,
  fallback = '/',
): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    // Browsers strip tabs/newlines, so "/\t/evil" becomes "//evil".
    /[\s\p{Cc}]/u.test(value)
  ) {
    return fallback;
  }
  return value;
}
