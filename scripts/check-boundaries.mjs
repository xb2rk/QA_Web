import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = process.cwd();
const sourceExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);
const ignoredDirs = new Set(['node_modules', 'dist', 'coverage', '.local', '.vite', '.git']);

const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) walk(join(dir, entry.name));
      continue;
    }
    const file = join(dir, entry.name);
    if (sourceExts.has(entry.name.slice(entry.name.lastIndexOf('.')))) files.push(file);
  }
}

for (const base of ['apps', 'packages', 'scripts']) {
  const dir = join(root, base);
  if (existsSync(dir)) walk(dir);
}

function toPosix(path) {
  return path.split(sep).join('/');
}

function ownerRoot(file) {
  const rel = toPosix(relative(root, file));
  const match = /^(apps|packages)\/([^/]+)\/src\//.exec(rel);
  return match ? `${match[1]}/${match[2]}/src` : null;
}

function featureKey(file, base) {
  const rel = toPosix(relative(root, file));
  const match = new RegExp(`^${base}/([^/]+)/`).exec(rel);
  return match ? match[1] : null;
}

function isPublicIndex(target, base, owner) {
  const rel = toPosix(relative(root, target)).replace(/\.(?:js|jsx)$/, '');
  return (
    rel === `${base}/${owner}` ||
    rel === `${base}/${owner}/index` ||
    rel === `${base}/${owner}/index.ts` ||
    rel === `${base}/${owner}/index.tsx`
  );
}

const importPatterns = [
  /\b(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
];

const violations = [];

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const owner = ownerRoot(file);
  for (const pattern of importPatterns) {
    for (const match of source.matchAll(pattern)) {
      const specifier = match[1];
      if (!specifier || specifier.startsWith('node:')) continue;

      if (specifier.startsWith('@aether/')) {
        const rest = specifier.slice('@aether/'.length);
        if (rest.includes('/')) {
          violations.push(`${toPosix(relative(root, file))}: deep package import "${specifier}"`);
          continue;
        }
        if (owner === 'apps/web/src' && rest !== 'contracts' && rest !== 'domain') {
          violations.push(
            `${toPosix(relative(root, file))}: web may only import @aether/contracts and @aether/domain, got "${specifier}"`,
          );
        } else if (owner === 'packages/contracts/src') {
          violations.push(
            `${toPosix(relative(root, file))}: contracts must not import internal packages, got "${specifier}"`,
          );
        } else if (
          owner === 'packages/config/src' &&
          (rest === 'db' || rest === 'domain' || rest === 'access')
        ) {
          violations.push(
            `${toPosix(relative(root, file))}: config must not import @aether/${rest}`,
          );
        }
        continue;
      }

      const isAlias = specifier.startsWith('@/');
      if (!isAlias && !specifier.startsWith('.')) continue;
      const target = isAlias
        ? resolve(root, 'apps/web/src', specifier.slice('@/'.length))
        : resolve(dirname(file), specifier);

      if (owner) {
        const targetOwner = ownerRoot(target);
        const targetRel = toPosix(relative(root, target));
        if (!targetOwner || !targetRel.startsWith(`${owner}/`)) {
          violations.push(
            `${toPosix(relative(root, file))}: relative import crosses package boundary "${specifier}"`,
          );
          continue;
        }
      }

      for (const [base, label] of [
        ['apps/web/src/features', 'feature'],
        ['apps/api/src/modules', 'module'],
      ]) {
        const fromKey = featureKey(file, base);
        const toKey = featureKey(target, base);
        if (toKey && fromKey !== toKey && !isPublicIndex(target, base, toKey)) {
          violations.push(
            `${toPosix(relative(root, file))}: cross-${label} deep import "${specifier}" (use ${toKey}/index.ts)`,
          );
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Boundary violations:');
  for (const violation of violations) console.error(`- ${violation}`);
  process.exit(1);
}

console.log(`Boundary check passed (${files.length} source files).`);
