import type { IdpTestResult } from '@donate/shared/idp';

import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import * as z from 'zod';

const MAX_BYTES = 256 * 1024;

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 4) return !blocked.check(address, 'ipv4');
  // BlockList treats IPv4 rules and ::ffff:0:0/96 as the same space, so
  // mapped addresses are unwrapped and checked against the IPv4 rules.
  const mapped = toMappedIpv4(address);
  if (mapped) return !blocked.check(mapped, 'ipv4');
  return !blocked.check(address, 'ipv6');
}

function toMappedIpv4(address: string): null | string {
  const hostname = new URL(`http://[${address}]`).hostname;
  const match =
    /^\[::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/.exec(
      hostname,
    );
  if (!match) return null;
  const [high, low] = [match[1], match[2]].map((part) =>
    Number.parseInt(part ?? '0', 16),
  ) as [number, number];
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(
    '.',
  );
}

const discoverySchema = z.object({
  authorization_endpoint: z.string().optional(),
  issuer: z.string(),
  scopes_supported: z.array(z.string()).optional(),
});

export interface DiscoveryOptions {
  /** Development only: allow http and private/loopback hosts. */
  allowPrivate: boolean;
  fetch?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
  timeoutMs?: number;
}

const defaultResolve = async (host: string) =>
  (await lookup(host, { all: true, verbatim: true })).map(
    (a) => a.address,
  );

/**
 * Fetches `${issuer}/.well-known/openid-configuration` for the "Test
 * configuration" action. Outside development only public https hosts are
 * contacted (SSRF protection); redirects are never followed.
 */
export async function testIssuer(
  issuer: string,
  options: DiscoveryOptions,
): Promise<IdpTestResult> {
  const at = new Date().toISOString();
  const fail = (message: string): IdpTestResult => ({
    at,
    details: null,
    message,
    ok: false,
  });

  let url: URL;
  try {
    url = new URL(
      `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`,
    );
  } catch {
    return fail('The issuer is not a valid URL.');
  }
  if (url.username || url.password) {
    return fail('The issuer URL must not contain credentials.');
  }
  if (url.protocol !== 'https:' && !options.allowPrivate) {
    return fail('The issuer must use https.');
  }
  if (!options.allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    let addresses: string[];
    try {
      addresses = isIP(host)
        ? [host]
        : await (options.resolve ?? defaultResolve)(host);
    } catch {
      return fail('The issuer host name could not be resolved.');
    }
    if (
      addresses.length === 0 ||
      !addresses.every(isPublicAddress)
    ) {
      return fail(
        'The issuer must be a public internet address.',
      );
    }
  }

  let body: string;
  try {
    const response = await (options.fetch ?? fetch)(url, {
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(options.timeoutMs ?? 5_000),
    });
    if (!response.ok) {
      return fail(
        `The issuer responded with HTTP ${String(response.status)}.`,
      );
    }
    body = await readLimited(response);
  } catch (error) {
    return fail(
      error instanceof Error && error.name === 'TimeoutError'
        ? 'The issuer did not respond in time.'
        : 'The issuer could not be reached.',
    );
  }

  let parsed: z.infer<typeof discoverySchema>;
  try {
    parsed = discoverySchema.parse(JSON.parse(body));
  } catch {
    return fail('The response is not an OpenID configuration.');
  }
  const details = {
    authorizationEndpoint: parsed.authorization_endpoint ?? null,
    issuer: parsed.issuer,
    scopesSupported: parsed.scopes_supported ?? [],
  };
  if (
    parsed.issuer.replace(/\/+$/, '') !==
    issuer.replace(/\/+$/, '')
  ) {
    return {
      at,
      details,
      message: `The issuer reports itself as "${parsed.issuer}"; enter exactly that value.`,
      ok: false,
    };
  }
  return {
    at,
    details,
    message: 'The OpenID configuration was found.',
    ok: true,
  };
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('Discovery document is too large.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}
