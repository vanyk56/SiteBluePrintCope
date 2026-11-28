import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { analyzeCss } from './analyze/css.mjs';
import { analyzeSections } from './analyze/page.mjs';
import { loadCrawl } from './analyze/site.mjs';
import { buildTokens } from './analyze/tokens.mjs';
import { crawl } from './crawler.mjs';
import { normalizeUrl, writeJSON } from './util.mjs';

function viewProfile(page) {
  return {
    viewport: page.raw.viewport,
    truncated: Boolean(page.raw.stats?.truncated),
    sections: page.sections.map(({ type, node }) => {
      const [x, y, width, height] = node.r;
      const style = node.s || {};
      return { type, x, y, width, height, display: style.display, gap: style.gap, padding: style.padding };
    }),
  };
}

export function designProfile(record, css) {
  const views = [record.raw, record.mobile?.raw].filter(Boolean).map((raw) => ({ raw, ...analyzeSections(raw) }));
  const tokens = buildTokens(views, analyzeCss(css, views.map(({ raw }) => raw)));
  return {
    version: 1,
    source: record.finalUrl,
    views: { desktop: viewProfile(views[0]), mobile: views[1] ? viewProfile(views[1]) : null },
    tokens: {
      colors: tokens.colors,
      colorRoles: tokens.roles,
      fonts: tokens.fonts,
      typeScale: tokens.typeScale,
      fontSizes: tokens.fontSizes,
      fontWeights: tokens.fontWeights,
      spacing: tokens.spacing,
      radii: tokens.radii,
      shadows: tokens.shadows,
      containers: tokens.containers,
      breakpoints: tokens.breakpoints,
      transitions: tokens.transitions,
    },
  };
}

export async function extractDesign(input, opts) {
  const url = normalizeUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`);
  if (!url || new URL(url).username || new URL(url).password) throw new Error('Укажи HTTP(S) URL без учётных данных.');
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'site-blueprint-design-'));
  try {
    await crawl(url, {
      ...opts,
      depth: 0, maxPages: 1, concurrency: 1, sitemap: false,
      robots: true, api: false, assets: false, html: false, snapshot: false,
      interactions: false, hover: false, cookies: false, blockTrackers: true,
      captureScreenshots: false, requireSuccessfulPage: true,
    }, temp);
    const { pages, css } = await loadCrawl(temp);
    const profile = designProfile(pages[0], css);
    const root = path.resolve(String(opts.out || 'output'));
    await fsp.mkdir(root, { recursive: true });
    const host = new URL(url).hostname.replace(/[^a-z0-9.-]+/gi, '-');
    const dir = await fsp.mkdtemp(path.join(root, `${host}-design-`));
    const file = path.join(dir, 'design.json');
    try {
      await writeJSON(file, profile);
    } catch (error) {
      await fsp.rm(dir, { recursive: true, force: true });
      throw error;
    }
    return file;
  } finally {
    await fsp.rm(temp, { recursive: true, force: true });
  }
}
