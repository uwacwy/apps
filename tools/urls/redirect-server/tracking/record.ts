import {
  type Database,
  hits,
  type HitSource,
} from '@urls/server-shared';

export async function recordHit(
  db: Database,
  linkId: number,
  source: HitSource,
) {
  await db.insert(hits).values({ linkId, source });
}
