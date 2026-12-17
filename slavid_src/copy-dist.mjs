import { existsSync, rmSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const src = path('./dist');

if (!existsSync(src)) throw new Error('dist not found, run the build first');

for (const target of [
  '../electron/dist/nodejs',
  '../android/app/src/main/assets/nodejs-project',
  '../android_tv/app/src/main/assets/nodejs-project',
]) {
  const dest = path(target);
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
  console.log(`copied dist -> ${target}`);
}