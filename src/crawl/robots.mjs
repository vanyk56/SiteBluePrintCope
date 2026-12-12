// Minimal robots.txt parser (Allow/Disallow with * and $, longest match wins) + sitemap.xml reader.
const UA = 'site-blueprint';
// crawlers of AI companies: "Disallow: /" for them means the owner objects to AI use of the content
const AI_BOTS = ['gptbot', 'chatgpt-user', 'oai-searchbot', 'claudebot', 'claude-web', 'claude-user', 'claude-searchbot', 'anthropic-ai', 'google-extended', 'ccbot', 'perplexitybot', 'perplexity-user', 'bytespider', 'applebot-extended', 'meta-externalagent', 'facebookbot', 'cohere-ai', 'diffbot', 'amazonbot', 'youbot', 'deepseekbot', 'mistralai-user', 'ai2bot', 'omgili', 'timpibot', 'imagesiftbot'];

export function parseRobots(text) {
  const groups = []; let cur = null; const sitemaps = [];
  for (let line of String(text || '').split(/\r?\n/)) {
    line = line.replace(/#.*$/, '').trim(); if (!line) continue;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!cur || cur.rules.length || cur.delay !== undefined) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); }
    else if (k === 'allow' || k === 'disallow') { if (cur && v) cur.rules.push({ allow: k === 'allow', path: v, re: toRe(v) }); }
    else if (k === 'crawl-delay') { if (cur) cur.delay = parseFloat(v); }
    else if (k === 'sitemap') sitemaps.push(v);
  }
  const group = groups.find((g) => g.agents.some((a) => a.includes(UA))) || groups.find((g) => g.agents.includes('*'));
  const aiBlocked = [...new Set(groups.filter((g) => g.rules.some((r) => !r.allow && r.path === '/')).flatMap((g) => g.agents).filter((a) => AI_BOTS.some((b) => a.includes(b))))];
  const rules = group ? group.rules : [];
  return {
    rules: rules.length, sitemaps, aiBlocked, delay: group && Number.isFinite(group.delay) ? group.delay : undefined,
    allowed(url) {
      let p; try { const u = new URL(url); p = (u.pathname || '/') + u.search; } catch { return true; }
      let best = null;
      for (const r of rules) if (r.re.test(p) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
      return !best || best.allow;
    },
  };
}
function toRe(pattern) {
  let s = pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  if (s.endsWith('$')) s = s.slice(0, -1) + '$'; else s += '';
  return new RegExp('^' + s);
}

export async function loadRobots(request, origin) {
  try {
    const r = await request.get(origin + '/robots.txt', { timeout: 15000, maxRedirects: 3 });
    if (!r.ok()) return { ...parseRobots(''), status: r.status() };
    const ct = r.headers()['content-type'] || '';
    const text = await r.text();
    if (/html/i.test(ct) && /<html/i.test(text)) return { ...parseRobots(''), status: 'html' };
    return { ...parseRobots(text), status: r.status() };
  } catch (e) { return { ...parseRobots(''), status: 'error' }; }
}

const decodeXml = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'");
const stripCdata = (s) => s.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();

/** Parse a sitemap XML (<urlset> or <sitemapindex>) into { urls: [{ url, priority }], sitemaps: string[], isIndex }. */
export function parseSitemapXml(text) {
  const xml = String(text || '');
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  const sitemaps = [];
  const urls = [];
  if (isIndex) {
    for (const block of xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)) {
      const m = /<loc\b[^>]*>\s*([\s\S]*?)\s*<\/loc>/i.exec(block[1]);
      if (m) sitemaps.push(decodeXml(stripCdata(m[1])));
    }
  }
  if (/<urlset[\s>]/i.test(xml) || !isIndex) {
    for (const block of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
      const m = /<loc\b[^>]*>\s*([\s\S]*?)\s*<\/loc>/i.exec(block[1]);
      if (!m) continue;
      const pm = /<priority\b[^>]*>\s*([\d.]+)\s*<\/priority>/i.exec(block[1]);
      const p = pm ? Number(pm[1]) : 0.5;
      urls.push({ url: decodeXml(stripCdata(m[1])), priority: Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0.5 });
    }
    if (!urls.length && !isIndex) {
      for (const m of xml.matchAll(/<loc\b[^>]*>\s*([\s\S]*?)\s*<\/loc>/gi)) {
        urls.push({ url: decodeXml(stripCdata(m[1])), priority: 0.5 });
      }
    }
  }
  return { urls, sitemaps: [...new Set(sitemaps)], isIndex };
}

/**
 * Discover sitemap URLs with multi-probe fallback (/sitemap.xml, /sitemap-0.xml, /sitemap_index.xml),
 * sitemap-index recursion (up to 25 docs), tombstone skipping, and <priority> extraction.
 * Returns { entries: [{ url, priority }], urls: string[] } or string[] when legacy mode is not needed.
 */
export async function sitemapEntries(request, candidates, limit = 500, { maxDocs = 25 } = {}) {
  const seenDocs = new Set();
  const queue = [];
  const pushDoc = (u) => { if (u && !seenDocs.has(u)) { seenDocs.add(u); queue.push(u); } };
  for (const c of candidates || []) pushDoc(c);
  // Add standard fallback probes based on origin of first candidate
  try {
    const first = candidates && candidates[0] ? new URL(candidates[0]).origin : null;
    if (first) {
      pushDoc(`${first}/sitemap.xml`);
      pushDoc(`${first}/sitemap-0.xml`);
      pushDoc(`${first}/sitemap_index.xml`);
    }
  } catch {}
  const byUrl = new Map();
  let fetched = 0;
  while (queue.length && fetched < maxDocs && byUrl.size < limit) {
    const u = queue.shift();
    if (/\.gz($|\?)/i.test(u)) continue;
    fetched++;
    try {
      const r = await request.get(u, { timeout: 15000, maxRedirects: 3 });
      if (!r.ok()) continue;
      const text = await r.text();
      const parsed = parseSitemapXml(text);
      if (parsed.isIndex) {
        for (const child of parsed.sitemaps.slice(0, maxDocs)) pushDoc(child);
        continue;
      }
      // Tombstone 200 with 0 URLs — continue probing sibling paths (/sitemap-0.xml, etc.)
      if (!parsed.urls.length) continue;
      for (const entry of parsed.urls) {
        const cur = byUrl.get(entry.url);
        if (!cur || entry.priority > cur.priority) byUrl.set(entry.url, entry);
        if (byUrl.size >= limit) break;
      }
    } catch {}
  }
  return [...byUrl.values()].sort((a, b) => b.priority - a.priority);
}

export async function sitemapUrls(request, candidates, limit = 200) {
  const entries = await sitemapEntries(request, candidates, limit);
  return entries.map((e) => e.url).slice(0, limit);
}
