import { loadApiEnv, loadRootEnv } from '@aether/config';
import { createDatabase } from '@aether/db';
import { GoogleIdentityProvider } from './modules/identity/index.js';
import { buildServer } from './server.js';

loadRootEnv();

const env = loadApiEnv(process.env);
const dbConnection = createDatabase(env.DATABASE_URL);
const identityProvider =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? new GoogleIdentityProvider(env) : null;

const app = await buildServer({
  env,
  db: dbConnection.db,
  identityProvider,
  logger: true,
});

const host = process.env.HOST ?? '127.0.0.1';

try {
  await app.listen({ port: env.PORT, host });
} catch (error) {
  console.error(error);
  await dbConnection.close();
  process.exit(1);
}

const shutdown = async () => {
  await app.close();
  await dbConnection.close();
  process.exit(0);
};

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
