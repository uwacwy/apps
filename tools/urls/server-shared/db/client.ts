import type { FastifyBaseLogger } from 'fastify';

import {
  drizzle,
  type NodePgDatabase,
} from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  close(): Promise<void>;
  db: Database;
  ping(): Promise<boolean>;
  ready(): Promise<void>;
}

export function createDatabase(
  connectionString: string,
  log: Pick<FastifyBaseLogger, 'error'>,
): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
  });
  const db = drizzle(pool, { schema });
  pool.on('error', (error) => {
    log.error(error);
  });

  return {
    close: () => pool.end(),
    db,
    ping: async () => {
      try {
        await pool.query('select 1');
        return true;
      } catch (error) {
        log.error(error);
        return false;
      }
    },
    ready: async () => {
      await db.select().from(schema.links).limit(0);
      await db.select().from(schema.hits).limit(0);
    },
  };
}
