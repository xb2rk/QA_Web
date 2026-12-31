import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadRootEnv } from './root-env.js';

const originalValue = process.env.AETHER_ROOT_ENV_TEST;
let tempDir: string | null = null;

afterEach(() => {
  if (originalValue === undefined) {
    delete process.env.AETHER_ROOT_ENV_TEST;
  } else {
    process.env.AETHER_ROOT_ENV_TEST = originalValue;
  }
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
});

describe('loadRootEnv', () => {
  it('loads the nearest .env walking up from a nested directory', () => {
    tempDir = mkdtempSync(join(tmpdir(), 'aether-env-'));
    const nestedDir = join(tempDir, 'apps', 'api');
    mkdirSync(nestedDir, { recursive: true });
    writeFileSync(join(tempDir, '.env'), 'AETHER_ROOT_ENV_TEST=loaded\n', 'utf8');

    const loadedPath = loadRootEnv(nestedDir);

    expect(loadedPath).toBe(join(tempDir, '.env'));
    expect(process.env.AETHER_ROOT_ENV_TEST).toBe('loaded');
  });
});
