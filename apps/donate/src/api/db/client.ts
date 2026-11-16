import {
  drizzle,
  type NodePgDatabase,
} from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  close(): Promise<void>;
  db: Database;
  migrate(migrationsFolder: string): Promise<void>;
  ping(): Promise<boolean>;
}

export function createDatabase(
  connectionString: string,
): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
  });
  const db = drizzle(pool, { schema });

  return {
    close: () => pool.end(),
    db,
    migrate: (migrationsFolder) =>
      migrate(db, { migrationsFolder }),
    ping: async () => {
      try {
        await pool.query('select 1');
        return true;
      } catch {
        return false;
      }
    },
  };
}
