import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const host = process.env['PGHOST_UNPOOLED'] || process.env['POSTGRES_HOST'] || process.env['PGHOST'];
const database = process.env['POSTGRES_DATABASE'] || process.env['PGDATABASE'];
const user = process.env['POSTGRES_USER'] || process.env['PGUSER'];
const password = process.env['POSTGRES_PASSWORD'] || process.env['PGPASSWORD'];

if (!host || !database || !user || !password) {
  throw new Error(
    'Faltan variables de Neon (POSTGRES_HOST/PGHOST, POSTGRES_DATABASE/PGDATABASE, POSTGRES_USER/PGUSER, POSTGRES_PASSWORD/PGPASSWORD).',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host,
    user,
    password,
    database,
    ssl: 'require',
  },
  verbose: true,
});
