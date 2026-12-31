import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export function findRootEnv(startDir: string = process.cwd()): string | null {
  let current = resolve(startDir);

  while (true) {
    const candidate = join(current, '.env');
    if (existsSync(candidate)) {
      return candidate;
    }

    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

export function loadRootEnv(startDir: string = process.cwd()): string | null {
  const envPath = findRootEnv(startDir);
  if (!envPath) {
    return null;
  }

  process.loadEnvFile(envPath);
  return envPath;
}
