import { type Database, hits } from '@urls/server-shared';
import { lt } from 'drizzle-orm';

export async function pruneHits(db: Database, days: number) {
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const removed = await db
    .delete(hits)
    .where(lt(hits.hitAt, cutoff))
    .returning({
      id: hits.id,
    });
  return removed.length;
}
