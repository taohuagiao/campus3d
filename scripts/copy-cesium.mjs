// Copy Cesium's static runtime assets into public/cesium so the dev server and
// the production build resolve them via CESIUM_BASE_URL (see index.html).
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/cesium/Build/Cesium');
const dest = resolve(root, 'public/cesium');
const dirs = ['Workers', 'ThirdParty', 'Assets', 'Widgets'];

if (!existsSync(src)) {
  console.error(`Cesium build not found at ${src}. Run "npm install" first.`);
  process.exit(1);
}

rmSync(dest, { recursive: true, force: true });
for (const dir of dirs) {
  cpSync(resolve(src, dir), resolve(dest, dir), { recursive: true });
}
console.log(`Copied Cesium assets -> public/cesium`);
