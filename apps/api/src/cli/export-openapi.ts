import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOpenApiDocument } from '../openapi.js';

const targetPath = fileURLToPath(
  new URL('../../../../apps/web/src/lib/api/openapi.json', import.meta.url),
);

const document = await buildOpenApiDocument();
mkdirSync(dirname(resolve(targetPath)), { recursive: true });
writeFileSync(targetPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
