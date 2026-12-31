import { describe, expect, it } from 'vitest';
import { createBaseServer } from './server.js';

describe('API bootstrap', () => {
  it('returns 200 for the liveness endpoint', async () => {
    const app = createBaseServer();
    const response = await app.inject({ method: 'GET', url: '/health/live' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });

    await app.close();
  });

  it('returns 404 for an unknown route', async () => {
    const app = createBaseServer();
    const response = await app.inject({ method: 'GET', url: '/api/v1/unknown' });

    expect(response.statusCode).toBe(404);

    await app.close();
  });
});
