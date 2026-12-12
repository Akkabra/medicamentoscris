import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const isCloudSql = Boolean(process.env['SQL_HOST']);

    if (isCloudSql) {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      const host = process.env['POSTGRES_HOST'] || process.env['PGHOST'];
      const connectionString =
        process.env['POSTGRES_URL'] ||
        process.env['POSTGRES_PRISMA_URL'] ||
        process.env['DATABASE_URL'];

      global._postgresPool = new Pool(
        host
          ? {
              host,
              user: process.env['POSTGRES_USER'] || process.env['PGUSER'],
              password: process.env['POSTGRES_PASSWORD'] || process.env['PGPASSWORD'],
              database: process.env['POSTGRES_DATABASE'] || process.env['PGDATABASE'],
              ssl: { rejectUnauthorized: false },
              max: 5,
              connectionTimeoutMillis: 15000,
            }
          : {
              connectionString,
              ssl: { rejectUnauthorized: false },
              max: 5,
              connectionTimeoutMillis: 15000,
            },
      );
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
