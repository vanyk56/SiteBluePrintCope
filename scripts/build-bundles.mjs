// Package only the runtime and explicitly selected documentation. Never include local output or .env.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ZipWriter } from '../extension/lib/zip.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => fs.readFile(path.join(root, file));
const { version } = JSON.parse(await read('package.json'));
const extension = 'site-blueprint-extension-v' + version + '.zip';
if (JSON.parse(await read('extension/manifest.json')).version !== version) throw Error('Run npm run build:extension');
const runtime = ['package.json','package-lock.json','LICENSE','bin/site-blueprint.mjs',
  'extension/lib/zip.js','site-blueprint-mcp.exe','docs/MCP.md','examples/mcp.json'];
for (const name of (await fs.readdir(path.join(root,'src'), {recursive:true})).sort()) {
  if (name.endsWith('.mjs')) runtime.push('src/' + name.split(path.sep).join('/'));
}
const packs = {
  mcp: runtime,
  windows: [...runtime,'site-blueprint.exe','sb.exe','site-blueprint-cli.exe','docs/CORE.md',
    'docs/BENCHMARKS.md','docs/benchmarks.json','dist/' + extension],
};
const files = [extension, 'site-blueprint.exe', 'sb.exe', 'site-blueprint-cli.exe', 'site-blueprint-mcp.exe'];
for (const name of files.slice(1)) {
  const exe = await read(name);
  if (!exe.equals(await read('dist/' + name)) || !exe.includes(Buffer.from(version + '.0','utf16le')))
    throw Error('Rebuild launchers before packaging: ' + name);
}
for (const [kind, entries] of Object.entries(packs)) {
  const zip = new ZipWriter();
  for (const file of entries) await zip.add(file, await read(file));
  await zip.add('README.md', (await read(kind === 'mcp' ? 'docs/MCP.md' : 'dist/RELEASE_NOTES_v' + version + '.md')).toString().replaceAll('](../docs/', '](docs/'));
  const name = 'site-blueprint-' + kind + '-v' + version + '.zip';
  await fs.writeFile(path.join(root,'dist',name), zip.finishBytes());
  files.push(name);
  console.log(name, zip.count);
}
const checksums = [];
for (const file of files) checksums.push(createHash('sha256').update(await read('dist/' + file)).digest('hex') + '  ' + file);
await fs.writeFile(path.join(root,'dist','SHA256SUMS-v' + version + '.txt'), checksums.join('\n') + '\n');
