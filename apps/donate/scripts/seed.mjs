// Development seed: brands the portal for United Way of Albany County
// and creates a published example partner organization through the admin
// API. Requires the server to be running (`npm run serve:ssr:donate`).
//
//   npm run db:seed
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

if (existsSync('.env')) process.loadEnvFile('.env');

const baseUrl =
  process.env.SEED_BASE_URL ?? 'http://localhost:4000';
const token = process.env.ADMIN_DEV_TOKEN;
const dataDir = resolve(process.env.DATA_DIR ?? './data');
const slug = 'example-university';

if (!token) {
  console.error(
    'ADMIN_DEV_TOKEN must be set (see .env.example).',
  );
  process.exit(1);
}

const uwacBrand = {
  homepageUrl: 'https://unitedwayalbanycounty.org',
  legalName: 'United Way of Albany County',
  name: 'United Way of Albany County',
  seo: {
    description:
      'Give to United Way of Albany County through payroll ' +
      'deduction with your workplace sign-in.',
    title: 'Workplace giving',
  },
  shortName: 'United Way',
};

async function api(method, path, body, headers = {}) {
  const response = await fetch(
    `${baseUrl}/api/admin/orgs${path}`,
    {
      body,
      headers: { authorization: `Bearer ${token}`, ...headers },
      method,
    },
  );
  if (!response.ok && response.status !== 409) {
    throw new Error(
      `${method} ${path} → ${String(response.status)} ${await response.text()}`,
    );
  }
  return response;
}

async function seedBrand() {
  const file = join(dataDir, 'app.json');
  const current = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : null;
  // Only replace the untouched generated default.
  if (current && current.name !== 'Workplace Giving') {
    console.log(`Keeping existing ${file}`);
    return;
  }
  await mkdir(dataDir, { recursive: true });
  await writeFile(
    file,
    `${JSON.stringify(uwacBrand, null, 2)}\n`,
  );
  console.log(`Wrote ${file}`);
}

const json = (value) => ({
  body: JSON.stringify(value),
  headers: { 'content-type': 'application/json' },
});

async function seedOrg() {
  const created = await send('POST', '', {
    name: 'Example University',
    slug,
  });
  console.log(
    created.status === 409
      ? `Organization "${slug}" already exists`
      : `Created organization "${slug}"`,
  );

  await send('PUT', `/${slug}/content/en-US`, {
    appealMarkdown: [
      '## Together, we make Albany County stronger',
      '',
      'Every gift through payroll deduction supports local programs',
      'in **education**, **financial stability** and **health**.',
      '',
      '- Sign in with your university account',
      '- Choose an amount per pay period',
      '- Change or stop your pledge at any time',
      '',
      '[Learn more about our impact](https://unitedwayalbanycounty.org)',
    ].join('\n'),
    seoDescription: null,
    seoTitle: null,
  });

  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160">
      <rect width="480" height="160" rx="16" fill="#492f24"/>
      <text x="240" y="100" font-family="sans-serif" font-size="44"
        font-weight="700" fill="#ffc425" text-anchor="middle">
        Example U
      </text>
    </svg>`,
  );
  const form = new FormData();
  form.set('alt', 'Example University');
  form.set(
    'file',
    new Blob([await sharp(svg).png().toBuffer()], {
      type: 'image/png',
    }),
    'logo.png',
  );
  await api('PUT', `/${slug}/logo`, form);

  await api(
    'PUT',
    `/${slug}/styles`,
    ':root {\n  --color-surface-alt: #ffe8a3;\n}\n',
    { 'content-type': 'text/css' },
  );

  // Employees sign in through the partner Dex in compose.yml.
  await send('PUT', `/${slug}/idp`, {
    clientSecret: 'partner-dev-secret',
    displayName: 'ExampleU Login',
    settings: {
      clientId: 'donate-broker',
      issuer:
        process.env.SEED_PARTNER_ISSUER ??
        'http://partner-idp.localhost:5560/dex',
    },
    type: 'oidc',
  });
  console.log(`Configured workplace sign-in for "${slug}"`);

  await send('POST', `/${slug}/admins/invites`, {
    email: 'jane.doe@example.edu',
  });
  console.log('Invited jane.doe@example.edu as an org admin');

  await send('PATCH', `/${slug}`, { status: 'published' });
  console.log(`Published ${baseUrl}/${slug}`);
}

async function send(method, path, payload) {
  const { body, headers } = json(payload);
  return api(method, path, body, headers);
}

await seedBrand();
await seedOrg();
