import { inc, sortedEntries } from '../util.mjs';

/** Extract balanced @keyframes blocks from raw CSS text without mid-block truncation. */
export function extractKeyframesFromCss(text, maxBlockLen = 16000) {
  const out = {};
  const src = String(text || '');
  const re = /@(?:-webkit-|-moz-)?keyframes\s+([\w-]+)\s*\{/gi;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1];
    if (out[name]) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < src.length && depth > 0) {
      const ch = src[i];
      if (ch === '"' || ch === "'") {
        const q = ch; i++;
        while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; }
      } else if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    if (depth === 0) {
      const block = src.slice(m.index, i).replace(/^@(?:-webkit-|-moz-)?keyframes/i, '@keyframes');
      if (block.length <= maxBlockLen) out[name] = block;
    }
  }
  return out;
}

/** Extract CSS @property rules (used by modern animated gradients and custom-property transitions). */
export function extractCssProperties(text) {
  const out = [];
  const src = String(text || '');
  const re = /@property\s+(--[\w-]+)\s*\{([^}]*)\}/gi;
  let m;
  while ((m = re.exec(src))) {
    out.push({ name: m[1], rule: m[0] });
  }
  return out;
}

export function analyzeCss(cssFiles, pages) {
  const bp = new Map(); const keyframes = {}; const fontFaces = []; const googleFonts = new Set();
  const cssProperties = []; const seenProp = new Set();
  const addProp = (rule) => {
    const m = /@property\s+(--[\w-]+)/i.exec(rule || '');
    if (!m || seenProp.has(m[1])) return;
    seenProp.add(m[1]);
    cssProperties.push(rule.trim());
  };
  const addFace = (body, base) => {
    const prop = (k) => { const m = new RegExp('(?:^|;|\\s)' + k + '\\s*:\\s*([^;]+)', 'i').exec(body); return m ? m[1].trim() : ''; };
    const family = prop('font-family').replace(/["']/g, '').trim();
    if (family) fontFaces.push({ family, weight: prop('font-weight') || '400', style: prop('font-style') || 'normal', src: prop('src').slice(0, 1500), base });
  };
  const addMedia = (text) => {
    for (const m of text.matchAll(/\((min|max)-width\s*:\s*([\d.]+)(px|em|rem)\s*\)/gi)) inc(bp, `${m[1].toLowerCase()}:${Math.round(m[3] === 'px' ? +m[2] : +m[2] * 16)}`);
    for (const m of text.matchAll(/\(\s*width\s*(>=|>|<=|<)\s*([\d.]+)(px|em|rem)\s*\)/gi)) inc(bp, `${m[1].startsWith('>') ? 'min' : 'max'}:${Math.round(m[3] === 'px' ? +m[2] : +m[2] * 16)}`);
  };
  for (const { url, text } of cssFiles) {
    try { if (/fonts\.googleapis\.com/.test(url)) for (const f of new URL(url).searchParams.getAll('family')) googleFonts.add(f); } catch {}
    for (const m of text.matchAll(/@media[^{]+\{/g)) addMedia(m[0]);
    for (const [k, v] of Object.entries(extractKeyframesFromCss(text))) if (!keyframes[k]) keyframes[k] = v;
    for (const pr of extractCssProperties(text)) addProp(pr.rule);
    for (const m of text.matchAll(/@font-face\s*\{([^}]*)\}/g)) addFace(m[1], url);
  }
  for (const p of pages) {
    for (const mq of p.mediaQueries || []) addMedia('(' + mq + ')');
    Object.assign(keyframes, Object.fromEntries(Object.entries(p.keyframes || {}).filter(([k]) => !keyframes[k])));
    for (const pr of p.cssProperties || []) addProp(pr);
    for (const ff of p.fontFaces || []) fontFaces.push(ff);
    for (const s of p.sheets || []) { try { if (/fonts\.googleapis\.com/.test(s)) for (const f of new URL(s).searchParams.getAll('family')) googleFonts.add(f); } catch {} }
  }
  const seen = new Set();
  const faces = fontFaces.filter((f) => { const k = f.family + '|' + f.weight + '|' + f.style + '|' + (f.src || '').slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true; });
  const breakpoints = sortedEntries(bp).map(([k, count]) => { const [type, px] = k.split(':'); return { type, px: +px, count }; }).filter((b) => b.px >= 320 && b.px <= 2560);
  return { breakpoints, keyframes, cssProperties, fontFaces: faces, googleFonts: [...googleFonts] };
}

export function fontUrlsFromFaces(faces) {
  const out = [];
  for (const f of faces) {
    for (const m of (f.src || '').matchAll(/url\(["']?([^"')]+)["']?\)\s*(?:format\(["']?([\w-]+)["']?\))?/g)) {
      if (m[1].startsWith('data:') && !f.allowData) continue; // inline fonts only from JS FontFace(ArrayBuffer)
      try { out.push({ url: new URL(m[1], f.base).href, family: f.family, weight: f.weight, style: f.style, stretch: f.stretch, variation: f.variation, display: f.display, format: m[2] || '', unicodeRange: f.unicodeRange || '' }); } catch {}
    }
  }
  return out;
}

// unicode-range: "U+0000-00FF, U+0131, U+04??" -> [[from, to], ...]
export function parseUnicodeRange(s) {
  const out = [];
  for (const part of String(s || '').split(',')) {
    const m = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim()); if (!m) continue;
    if (m[1].includes('?')) { out.push([parseInt(m[1].replace(/\?/g, '0'), 16), parseInt(m[1].replace(/\?/g, 'f'), 16)]); continue; }
    const a = parseInt(m[1], 16); out.push([a, m[2] ? parseInt(m[2], 16) : a]);
  }
  return out;
}
// does a font subset cover any character used on the page?
export function rangeHits(range, codePoints) {
  const R = parseUnicodeRange(range); if (!R.length) return true;
  return codePoints.some((c) => c > 32 && R.some(([a, b]) => c >= a && c <= b));
}
export function subsetName(range) {
  const R = parseUnicodeRange(range); if (!R.length) return '';
  const has = (a, b) => R.some(([x, y]) => x <= b && y >= a);
  if (has(0x0400, 0x04ff)) return has(0x0460, 0x052f) && !has(0x0410, 0x044f) ? 'cyrillic-ext' : 'cyrillic';
  if (has(0x0370, 0x03ff)) return 'greek';
  if (has(0x1ea0, 0x1ef9) && !has(0x0041, 0x005a)) return 'vietnamese';
  if (has(0x0041, 0x007a)) return 'latin';
  if (has(0x0100, 0x024f)) return 'latin-ext';
  return 'u' + R[0][0].toString(16);
}
