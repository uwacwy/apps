#!/usr/bin/env node
/**
 * Seeds the urls tool with fake click and scan activity for local dev.
 *
 * Creates a few `demo-*` links (backdated so their whole history shows on
 * the detail page) and inserts ~30 days of hits for every link.
 *
 * Usage:
 *   node scripts/seed-urls-activity.mjs [--days 30] [--owner <sub>] [--reset]
 *
 *   --days   How many days of history to generate (default 30).
 *   --owner  owner_sub for the demo links (default: newest link's owner).
 *   --reset  Delete demo links (and their hits) before seeding.
 *
 * Connects to DATABASE_URL, falling back to the compose `tools-postgres`.
 */
import { parseArgs } from 'node:util';
import pg from 'pg';

const { values: args } = parseArgs({
  options: {
    days: { default: '30', type: 'string' },
    owner: { type: 'string' },
    reset: { default: false, type: 'boolean' },
  },
});

const DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgres://tools:tools@localhost:5433/tools';
const DAYS = Math.max(1, Number.parseInt(args.days, 10) || 30);
const DAY_MS = 86_400_000;

const DEMO_LINKS = [
  {
    slug: 'demo-campaign',
    target: 'https://example.org/campaign',
    title: 'Demo: Annual campaign',
    // Busy link with a QR-heavy event spike.
    traffic: { link: 14, qr: 6, spikeDay: 9 },
  },
  {
    slug: 'demo-volunteer',
    target: 'https://example.org/volunteer',
    title: 'Demo: Volunteer sign-up',
    traffic: { link: 5, qr: 2 },
  },
  {
    slug: 'demo-flyer',
    target: 'https://example.org/flyer',
    title: 'Demo: Printed flyer',
    // Mostly scanned from paper.
    traffic: { link: 1, qr: 7 },
  },
];

const DEFAULT_TRAFFIC = { link: 3, qr: 1 };

/** Weekdays are busier, plus a gentle upward trend and optional spike. */
function dailyMean(base, date, index, spikeDay) {
  const dow = date.getUTCDay();
  const weekday = dow === 0 || dow === 6 ? 0.45 : 1;
  const trend = 0.7 + (0.6 * index) / DAYS;
  const spike =
    spikeDay !== undefined &&
    Math.abs(DAYS - 1 - index - spikeDay) <= 1
      ? 4
      : 1;
  return base * weekday * trend * spike;
}

function generateHits(linkId, createdAt, traffic) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const now = Date.now();
  const rows = [];

  for (let i = 0; i < DAYS; i++) {
    const day = new Date(
      today.getTime() - (DAYS - 1 - i) * DAY_MS,
    );
    for (const source of ['link', 'qr']) {
      const count = poisson(
        dailyMean(traffic[source], day, i, traffic.spikeDay),
      );
      for (let n = 0; n < count; n++) {
        const at = day.getTime() + timeOfDay();
        if (at >= createdAt.getTime() && at <= now) {
          rows.push({ at: new Date(at), linkId, source });
        }
      }
    }
  }
  return rows;
}

/** Knuth's Poisson sampler; fine for the small means used here. */
function poisson(mean) {
  const limit = Math.exp(-mean);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.random();
  } while (p > limit);
  return k - 1;
}

/** Random time of day, peaking around 11:00 Mountain (18:00 UTC). */
function timeOfDay() {
  const jitter = (Math.random() + Math.random() - 1) * 5;
  const hour = Math.min(
    23,
    Math.max(0, Math.round(18 + jitter)),
  );
  return (hour * 3600 + Math.floor(Math.random() * 3600)) * 1000;
}

const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();

try {
  await client.query('begin');

  if (args.reset) {
    const { rowCount } = await client.query(
      `delete from links where url_slug like 'demo-%'`,
    );
    console.log(`Removed ${rowCount} demo link(s).`);
  }

  const owner =
    args.owner ??
    (
      await client.query(
        `select owner_sub, owner_email, owner_name from links
         order by created_at desc limit 1`,
      )
    ).rows[0];
  const ownerRow =
    typeof owner === 'string'
      ? { owner_email: null, owner_name: null, owner_sub: owner }
      : (owner ?? {
          owner_email: null,
          owner_name: null,
          owner_sub: 'seed',
        });

  const createdAt = new Date(Date.now() - (DAYS + 15) * DAY_MS);
  for (const demo of DEMO_LINKS) {
    await client.query(
      `insert into links
         (url_slug, target_url, title, owner_sub, owner_email, owner_name,
          created_at, updated_at, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $7, 'Seeded by scripts/seed-urls-activity.mjs')
       on conflict do nothing`,
      [
        demo.slug,
        demo.target,
        demo.title,
        ownerRow.owner_sub,
        ownerRow.owner_email,
        ownerRow.owner_name,
        createdAt,
      ],
    );
  }

  const { rows: allLinks } = await client.query(
    `select id, url_slug, created_at from links order by id`,
  );
  const trafficBySlug = new Map(
    DEMO_LINKS.map((d) => [d.slug, d.traffic]),
  );

  let total = 0;
  for (const link of allLinks) {
    const hits = generateHits(
      link.id,
      link.created_at,
      trafficBySlug.get(link.url_slug) ?? DEFAULT_TRAFFIC,
    );
    if (hits.length) {
      await client.query(
        `insert into hits (link_id, source, hit_at)
         select * from unnest($1::bigint[], $2::text[], $3::timestamptz[])`,
        [
          hits.map((h) => h.linkId),
          hits.map((h) => h.source),
          hits.map((h) => h.at),
        ],
      );
    }
    total += hits.length;
    console.log(`  /${link.url_slug}: ${hits.length} hits`);
  }

  await client.query('commit');
  console.log(
    `Inserted ${total} hits across ${allLinks.length} link(s) over ${DAYS} days.`,
  );
} catch (error) {
  await client.query('rollback');
  throw error;
} finally {
  await client.end();
}
