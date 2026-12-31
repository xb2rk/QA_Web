import { buildServer } from './server.js';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';

const app = buildServer();

try {
  await app.listen({ port, host });
} catch (error) {
  console.error(error);
  process.exit(1);
}
