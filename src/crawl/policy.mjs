// Crawl candidate ranking, URL glob allow/block filters, explicit route parsing, and CSP diagnostics.
// Inspired by Uncage crawl-policy & design-clone multi-page route discovery.
import { normalizeUrl } from '../util.mjs';

/** Convert a glob pattern (* ? [abc]) into an anchored RegExp. Returns null if malformed. */
export function globToRegExp(pattern) {
  let re = '';
  const s = String(pattern || '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '*') re += '.*';
    else if (ch === '?') re += '.';
    else if (ch === '[') {
      const close = s.indexOf(']', i + 1);
      if (close === -1) return null;
      let cls = s.slice(i + 1, close);
      if (cls.startsWith('!')) cls = '^' + cls.slice(1);
      re += `[${cls}]`;
      i = close;
    } else if ('.+^${}()|\\'.includes(ch)) re += '\\' + ch;
    else re += ch;
  }
  try { return new RegExp(`^${re}$`, 'i'); } catch { return null; }
}

export function matchGlobList(url, patterns) {
  if (!patterns || !patterns.length) return false;
  for (const p of patterns) {
    const rx = globToRegExp(p.trim());
    if (rx && rx.test(url)) return true;
  }
  return false;
}

export function splitListOpt(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.flatMap((v) => String(v).split(',')).map((s) => s.trim()).filter(Boolean);
  return String(val).split(',').map((s) => s.trim()).filter(Boolean);
}

/** Check whether a URL passes optional --allow-url / --block-url glob lists (block takes precedence). */
export function passesUrlFilters(url, allowList = [], blockList = []) {
  if (blockList.length && matchGlobList(url, blockList)) return false;
  if (allowList.length && !matchGlobList(url, allowList)) return false;
  return true;
}

/**
 * Parse explicit --pages / --routes list (e.g. "/,/about,/pricing" or full URLs) into normalized absolute URLs.
 */
export function parseExplicitPages(pagesOpt, origin) {
  const raw = splitListOpt(pagesOpt);
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    const abs = normalizeUrl(entry, origin);
    if (abs && !seen.has(abs)) { seen.add(abs); out.push(abs); }
  }
  return out;
}

/**
 * Rank crawl candidates so key site tabs/pages are always crawled first:
 *   1. Seed URL (depth 0)
 *   2. Explicitly requested --pages
 *   3. Navigation links (header / nav / dropdown / burger menu)
 *   4. Higher sitemap <priority> (when >= 0.7)
 *   5. Shallower depth
 *   6. Higher inbound link count (referenced from more places)
 *   7. Lower prio bucket (main < footer < sitemap)
 *   8. Discovery order
 */
export function rankCrawlCandidates(a, b) {
  if (Boolean(a.isSeed) !== Boolean(b.isSeed)) return a.isSeed ? -1 : 1;
  if (Boolean(a.isExplicit) !== Boolean(b.isExplicit)) return a.isExplicit ? -1 : 1;
  if (Boolean(a.isNavigation) !== Boolean(b.isNavigation)) return a.isNavigation ? -1 : 1;
  const aHighSm = (a.sitemapPriority ?? -1) >= 0.7 ? a.sitemapPriority : -1;
  const bHighSm = (b.sitemapPriority ?? -1) >= 0.7 ? b.sitemapPriority : -1;
  if (aHighSm !== bHighSm) return bHighSm - aHighSm;
  if (a.depth !== b.depth) return a.depth - b.depth;
  const inDiff = (b.inboundLinks || 0) - (a.inboundLinks || 0);
  if (inDiff !== 0) return inDiff;
  const smDiff = (b.sitemapPriority ?? -1) - (a.sitemapPriority ?? -1);
  if (smDiff !== 0) return smDiff;
  if ((a.prio ?? 5) !== (b.prio ?? 5)) return (a.prio ?? 5) - (b.prio ?? 5);
  return (a.order ?? 0) - (b.order ?? 0);
}

/** Priority-only filter: keep only seed, explicit pages, navigation links, or high-priority sitemap pages (>= 0.5). */
export function isEligibleCandidate(candidate, { maxDepth = 2, priorityOnly = false } = {}) {
  if (candidate.depth > maxDepth && !candidate.isExplicit) return false;
  if (!priorityOnly) return true;
  return Boolean(candidate.isSeed || candidate.isExplicit || candidate.isNavigation || (candidate.sitemapPriority ?? -1) >= 0.5);
}

/** Summarize restrictive CSP headers seen during crawl. */
export function parseCspSummary(headerVal) {
  if (!headerVal) return null;
  const dirs = {};
  for (const part of String(headerVal).split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...vals] = trimmed.split(/\s+/);
    if (name) dirs[name.toLowerCase()] = vals;
  }
  const restrictive = [];
  for (const k of ['script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'frame-src']) {
    const v = dirs[k];
    if (!v) continue;
    if (v.includes("'none'") || (v.length === 1 && v[0] === "'self'")) restrictive.push(`${k}: ${v.join(' ')}`);
  }
  return { directives: Object.keys(dirs), restrictive };
}

// A matching label alone never authorizes a host. Require an actual HTTP redirect
// from the seed or two distinct source paths before accepting a new origin.
export function redirectTracker(start) {
  const paths = new Map();
  const brand = (u) => /^([a-z0-9-]+)\.[a-z]{2,}$/.exec(u.hostname.replace(/^www\./, ''))?.[1];
  const seed = new URL(start);
  return (source, target, isSeed) => {
    const u = new URL(target);
    if (!brand(seed) || brand(seed) !== brand(u) || u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    if (!paths.has(u.origin)) paths.set(u.origin, new Set());
    const seen = paths.get(u.origin);
    seen.add(new URL(source).pathname);
    return isSeed || seen.size >= 2;
  };
}
