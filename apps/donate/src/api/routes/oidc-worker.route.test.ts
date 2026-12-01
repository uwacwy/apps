import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

import { trustedDomainsScript } from './oidc-worker.route';

interface TrustedDomains {
  default: {
    accessTokenDomains: RegExp[];
    oidcDomains: RegExp[];
    showAccessToken: boolean;
  };
}

function evaluate(
  issuer: string,
  origin: string,
): TrustedDomains {
  const context = { self: { location: { origin } } };
  return runInNewContext(
    `${trustedDomainsScript(issuer)}; trustedDomains`,
    context,
  ) as TrustedDomains;
}

const matches = (patterns: RegExp[], url: string) =>
  patterns.some((p) => p.test(url));

describe('trustedDomainsScript', () => {
  const domains = evaluate(
    'https://login.example.org/dex',
    'https://donate.example.org',
  ).default;

  it('hides access tokens from page scripts', () => {
    expect(domains.showAccessToken).toBe(false);
  });

  it.each([
    ['https://login.example.org/dex', true],
    ['https://login.example.org/dex/token', true],
    ['https://login.example.org/dexterity', false],
    ['https://loginXexample.org/dex/token', false],
    ['https://login.example.org.evil.com/dex', false],
    ['https://evil.com/?https://login.example.org/dex', false],
  ])('treats %s as the issuer: %s', (url, expected) => {
    expect(matches(domains.oidcDomains, url)).toBe(expected);
  });

  it.each([
    ['https://donate.example.org/api', true],
    ['https://donate.example.org/api/me', true],
    ['https://donate.example.org/apix', false],
    ['https://donate.example.org/', false],
    ['https://donateXexample.org/api/me', false],
    ['https://donate.example.org.evil.com/api/me', false],
  ])('sends tokens to %s: %s', (url, expected) => {
    expect(matches(domains.accessTokenDomains, url)).toBe(
      expected,
    );
  });
});
