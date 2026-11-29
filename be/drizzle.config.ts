import { defineConfig } from 'drizzle-kit';

process.loadEnvFile?.('.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATA_POSTGRESQL! },
});
