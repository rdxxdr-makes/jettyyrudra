import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
const env = process.env;
const guess =
  env.VERCEL_GIT_PROVIDER === 'github' && env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG
    ? env.VERCEL_GIT_REPO_OWNER + '/' + env.VERCEL_GIT_REPO_SLUG
    : '';
const repo = env.JETPING_REPO ?? guess;
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
if (repo && repo !== 'off') {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) throw Error('JETPING_REPO must be owner/repo');
  await writeFile('dist/js/config.js', 'export const repository = ' + JSON.stringify(repo) + ';\n');
}
const hash = createHash('sha256');
for (const name of (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name))
  .sort())
  hash.update(await readFile(name));
const sw = await readFile('public/sw.js', 'utf8');
await writeFile('dist/sw.js', sw.replace('jetping-1', 'jetping-' + hash.digest('hex').slice(0, 16)));
console.log('Ready to serve dist/ at the domain root.');
