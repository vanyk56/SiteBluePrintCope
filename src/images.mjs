import path from 'node:path';
import fs from 'node:fs/promises';
import { DEFAULTS } from './config.mjs';
import { crawl } from './crawler.mjs';
import { normalizeUrl, writeJSON } from './util.mjs';

export async function downloadImages(input, options = {}) {
  if (typeof input !== 'string' || !input.trim()) throw Error('Укажите ссылку на сайт.');
  const url = normalizeUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : 'https://' + input);
  if (!url || new URL(url).username || new URL(url).password) throw Error('Укажите ссылку HTTP(S) без логина и пароля.');
  const opts = {...DEFAULTS, ...options};
  for (const key of ['maxPages','maxAssets','depth','concurrency']) {
    if (!Number.isSafeInteger(opts[key]) || opts[key] < (key === 'depth' ? 0 : 1)) throw Error('Недопустимое значение ' + key);
  }
  if (!(opts.maxAssetMb > 0 && Number.isFinite(opts.maxAssetMb))) throw Error('Недопустимый размер файла');
  const root = path.resolve(String(opts.out));
  await fs.mkdir(root, {recursive:true});
  const host = new URL(url).hostname.replace(/[^a-z0-9.-]/gi,'-');
  const outDir = await fs.mkdtemp(path.join(root, host + '-images-'));
  const directory = path.join(outDir,'images');
  await fs.mkdir(directory);
  const summary = await crawl(url, {
    ...opts, imagesOnly:true, robots:true, dryRun:false, assets:true, api:false, html:false,
    snapshot:false, llm:false, verify:false, interactions:false, hover:false, cookies:false,
    captureScreenshots:false, requireSuccessfulPage:true, perTemplate:opts.maxPages,
  }, outDir);
  const report = path.join(outDir, 'manifest.json');
  await writeJSON(report, summary);
  return {directory, report, ...summary};
}
