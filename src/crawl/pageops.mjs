// Page-level operations: settling, cookie banners, lazy-load scrolling, screenshots, LLM sheets, probes.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ensureDir, sleep, limiter } from '../util.mjs';
import { log } from '../log.mjs';
import { decodePng, cropRows } from '../capture/png.mjs';
import { forceLazyInPage, autoScrollInPage, finishAnimationsInPage, waitAssetsInPage, freezeMotionInPage, unfreezeMotionInPage } from '../inpage/prepare.mjs';

// DOM quiet time, independent of long polling, streams and background analytics.
// Ignore style-only animation ticks. Recheck visible images on each poll (late srcset swaps).
export async function settle(page, ms = 8000) {
  const budgetMs = Math.max(0, Math.min(ms, 3200));
  let deadline;
  try {
    const ready = page.evaluate((budget) => new Promise((resolve) => {
      const start = performance.now();
      let changed = start;
      const observer = new MutationObserver(() => { changed = performance.now(); });
      observer.observe(document, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ['src', 'srcset', 'hidden', 'open'] });
      const timer = setInterval(() => {
        const now = performance.now();
        if (now - start < budget) {
          if (now - changed < 650 || document.fonts?.status === 'loading') return;
          if (document.scripts.length && (document.body?.innerText.length || 0) < 180 &&
              (now - start < 1100 || document.readyState !== 'complete' || document.querySelector('[aria-busy=true], [data-loading=true], [class*=skeleton i]'))) return;
          for (const img of document.images) {
            if (img.complete) continue;
            const r = img.getBoundingClientRect();
            if (r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) return;
          }
        }
        observer.disconnect();
        clearInterval(timer);
        resolve(now - start >= budget ? 'timeout' : 'stable');
      }, 50);
    }), budgetMs);
    // Browser timers may be starved by the site's main thread.
    return await Promise.race([ready, new Promise(r => { deadline = setTimeout(() => r('timeout'), budgetMs + 100); })]);
  } catch { return 'navigation'; }
  finally { clearTimeout(deadline); }
}

const ACCEPT = '^(accept|accept all|accept all cookies|accept cookies|allow all|allow cookies|agree|i agree|i accept|got it|ok|okay|understood|continue|принять|принять все|принять всё|согласен|согласна|согласиться|хорошо|понятно|ок|разрешить|разрешить все|akzeptieren|alle akzeptieren|accepter|tout accepter|aceptar|aceptar todo|accetta|accetta tutto|aceitar|zgadzam się)$';
export async function dismissCookies(page) {
  try {
    return await page.evaluate((src) => {
      const rx = new RegExp(src, 'i');
      for (const el of document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')) {
        const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
        if (!t || t.length > 32 || !rx.test(t)) continue;
        const box = el.closest('[class*="cookie" i], [id*="cookie" i], [class*="consent" i], [id*="consent" i], [class*="gdpr" i], [class*="privacy" i], [aria-label*="cookie" i], [aria-label*="consent" i], [role="dialog"], [role="alertdialog"]');
        if (!box) continue;
        el.click(); return t;
      }
      return '';
    }, ACCEPT);
  } catch { return ''; }
}

// The in-page parts live in src/inpage/prepare.mjs (shared with the browser extension).
// Lazy images: native loading="lazy" -> eager, data-src / data-srcset -> src / srcset (JS lazy loaders).
export async function forceLazy(page) { try { return await page.evaluate(forceLazyInPage); } catch { return 0; } }

// Scrolls the page in steps (waits for images loading near the viewport) and back to the top; scroll-reveal content
// that the page hides again after it left the viewport gets its revealed state back. → { steps, revealed, restored }
export async function autoScroll(page, { maxSteps = 90, budgetMs = 25000, reveal = true } = {}) {
  try {
    let timer;
    const res = await Promise.race([
      page.evaluate(autoScrollInPage, { maxSteps, budgetMs, reveal }),
      new Promise((r) => { timer = setTimeout(() => r(null), budgetMs + 10000); }),
    ]);
    clearTimeout(timer);
    return res;
  } catch { return null; }
}

// Finite CSS transitions / animations (scroll-reveal, entrance effects) jump to their end state, so styles are captured
// settled instead of mid-fade (opacity 0.9, translate-y 2px on the first row of cards).
export async function finishAnimations(page) { try { return await page.evaluate(finishAnimationsInPage); } catch { return 0; } }

// Waits for fonts and for images that are still loading — while they keep finishing (stops after 3 s without progress).
export async function waitAssets(page, ms = 12000) { try { await page.evaluate(waitAssetsInPage, ms); } catch {} }

// Motion kill-switch around screenshots (same state for the original and the clone)
export async function freezeMotion(page) { try { return await page.evaluate(freezeMotionInPage); } catch { return false; } }
export async function unfreezeMotion(page) { try { return await page.evaluate(unfreezeMotionInPage); } catch { return false; } }

export async function fullScreenshot(page, file, docH, maxH = 16000) {
  await ensureDir(path.dirname(file));
  const vp = page.viewportSize();
  try {
    if (docH > maxH) await page.screenshot({ path: file, fullPage: true, animations: 'disabled', timeout: 90000, clip: { x: 0, y: 0, width: vp.width, height: maxH } });
    else await page.screenshot({ path: file, fullPage: true, animations: 'disabled', timeout: 90000 });
    return { file, truncated: docH > maxH };
  } catch (e) {
    log.warn('Полный скриншот не удался, делаю обрезанный:', String(e.message).split('\n')[0]);
    try { await page.screenshot({ path: file, fullPage: true, timeout: 60000, clip: { x: 0, y: 0, width: vp.width, height: Math.min(docH, 6000) } }); return { file, truncated: true }; } catch { return null; }
  }
}

export async function sectionShots(page, sections, dir, slugBase, { fullFile = null, budgetMs = 20000 } = {}) {
  await ensureDir(dir);
  const t0 = Date.now();
  const vp = page.viewportSize(); const out = [];
  // Crop directly from the already-captured full-page screenshot when available:
  // avoids N full-page Chromium re-rasterizations (which can take 20-30s EACH on GPU-heavy sites!).
  let fullImg = null;
  let dpr = 1;
  if (fullFile) {
    try {
      const buf = await fsp.readFile(fullFile);
      fullImg = await decodePng(buf);
      if (fullImg && vp && vp.width > 0) dpr = fullImg.width / vp.width;
    } catch {}
  }
  for (const s of sections) {
    if (Date.now() - t0 > budgetMs) break;
    const [x, y, w, h] = s.node.r;
    if (h < 8 || w < 8) continue;
    const name = `${String(s.index + 1).padStart(2, '0')}-${s.type}.png`;
    const file = path.join(dir, name);
    const y0 = Math.max(0, y);
    const clipH = Math.min(h, 5000);
    if (fullImg) {
      if (y0 * dpr >= fullImg.height - 2) continue;
      try {
        const cropped = await cropRows(fullImg, y0 * dpr, clipH * dpr);
        if (cropped) {
          await fsp.writeFile(file, cropped);
          out.push({ index: s.index, type: s.type, file });
        }
      } catch (e) { log.debug('section crop failed', slugBase, s.index, e.message); }
      continue;
    }
    try {
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled', timeout: 8000, clip: { x: 0, y: y0, width: vp.width, height: clipH } });
      out.push({ index: s.index, type: s.type, file });
    } catch (e) { log.debug('section shot failed', slugBase, s.index, e.message); }
  }
  return out;
}

// --- downscaled JPEG "sheets" for vision LLMs, produced with a canvas in a helper page (no native deps) ---
export function createSheetMaker(context) {
  let helper = null; let current = null; const lock = limiter(1);
  async function ensure() {
    if (helper && !helper.isClosed()) return helper;
    helper = await context.newPage();
    await helper.route('http://sb.local/**', (route) => {
      if (route.request().url().includes('/img')) return route.fulfill({ status: 200, contentType: 'image/png', body: current });
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body></body></html>' });
    });
    await helper.goto('http://sb.local/blank');
    return helper;
  }
  return {
    make: (pngFile, outPrefix, { width = 1000, maxH = 2000, max = 4, quality = 0.72, dpr = 1 } = {}) => lock(async () => {
      if (max <= 0) return [];
      current = await fsp.readFile(pngFile);
      const h = await ensure();
      const res = await h.evaluate(async ({ width, maxH, max, quality }) => {
        const img = new Image(); img.src = '/img?' + Date.now(); await img.decode();
        const W0 = img.naturalWidth, H0 = img.naturalHeight;
        let scale = Math.min(1, width / W0);
        let n = Math.ceil((H0 * scale) / maxH);
        if (n > max) { scale = Math.max(Math.min(scale, (max * maxH) / H0), Math.min(scale, 640 / W0)); n = Math.ceil((H0 * scale) / maxH); }
        const step = Math.ceil(maxH / scale);
        let pick = [...Array(n).keys()];
        if (n > max) { const p = new Set(); for (let i = 0; i < max; i++) p.add(Math.round((i * (n - 1)) / Math.max(1, max - 1))); pick = [...p]; }
        const sheets = [];
        for (const i of pick) {
          const sy = i * step, sh = Math.min(step, H0 - sy); if (sh <= 0) continue;
          const c = document.createElement('canvas'); c.width = Math.round(W0 * scale); c.height = Math.max(1, Math.round(sh * scale));
          const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, sy, W0, sh, 0, 0, c.width, c.height);
          sheets.push({ i, y0: sy, y1: sy + sh, data: c.toDataURL('image/jpeg', quality) });
        }
        return { total: n, sheets };
      }, { width, maxH, max, quality });
      const out = [];
      await ensureDir(path.dirname(outPrefix));
      for (const s of res.sheets) {
        const file = `${outPrefix}-${s.i + 1}.jpg`;
        await fsp.writeFile(file, Buffer.from(s.data.split(',')[1], 'base64'));
        out.push({ file, y0: Math.round(s.y0 / dpr), y1: Math.round(s.y1 / dpr), part: s.i + 1, of: res.total });
      }
      return out;
    }),
    close: async () => { try { if (helper) await helper.close(); } catch {} },
  };
}

// --- probes ---
const NO_ANIM = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important;scroll-behavior:auto!important}';
function diffState(a, b) { const d = {}; if (!a || !b) return d; for (const k of Object.keys(a)) if (a[k] !== b[k] && k !== 'hostText') d[k] = [a[k], b[k]]; return d; }

// skip: Set of signatures already probed on earlier pages (shared header/footer are hovered only once per crawl)
export async function probeHover(page, interactive, { max = 36, budgetMs = 15000, skip = null } = {}) {
  const t0 = Date.now(); const out = [];
  const seen = new Set();
  const uniq = interactive.filter((x) => x.kind === 'link' || x.kind === 'button' || x.kind === 'tab')
    .filter((x) => { if (seen.has(x.sig) || (skip && skip.has(x.sig))) return false; seen.add(x.sig); return true; });
  // round-robin over areas so that the footer is not starved by a long header/main
  const byArea = new Map(); for (const x of uniq) { const a = x.area === 'nav' ? 'header' : x.area; if (!byArea.has(a)) byArea.set(a, []); byArea.get(a).push(x); }
  const queues = ['header', 'main', 'footer'].map((a) => byArea.get(a) || []); const cands = [];
  while (cands.length < max && queues.some((q) => q.length)) for (const q of queues) if (q.length && cands.length < max) cands.push(q.shift());
  if (!cands.length) return out;
  try { await page.addStyleTag({ content: NO_ANIM }); } catch {}
  for (const it of cands) {
    if (Date.now() - t0 > budgetMs) break;
    if (skip) skip.add(it.sig);
    try {
      const loc = page.locator(`[data-sb-id="${it.id}"]`).first();
      if (!(await loc.isVisible().catch(() => false))) continue;
      const before = await page.evaluate((id) => window.__sb && window.__sb.hoverState(id), it.id);
      if (!before) continue;
      await loc.hover({ timeout: 700, force: true });
      await sleep(70);
      const after = await page.evaluate((id) => window.__sb.hoverState(id), it.id);
      const self = diffState(before.self, after.self);
      const kidDiffs = (before.kids || []).map((k, i) => diffState(k, (after.kids || [])[i])).map((d, i) => ({ i, d })).filter((x) => Object.keys(x.d).length);
      let reveals = '';
      if (after.hostText && after.hostText.length > (before.hostText || '').length + 15) reveals = after.hostText.slice(0, 2500);
      if (Object.keys(self).length || kidDiffs.length || reveals) out.push({ id: it.id, sig: it.sig, area: it.area, text: it.text, diff: self, kids: kidDiffs, reveals });
      await page.mouse.move(1, 1);
    } catch (e) { log.debug('hover', it.id, String(e.message).split('\n')[0]); }
  }
  try { await page.mouse.move(1, 1); } catch {}
  return out;
}

// Hover-revealed menus (dropdowns / mega-menus) in header & nav: hosts that contain a hidden block with links.
export async function probeDropdowns(page, dir, slug, { max = 10, portals = true, clicks = true } = {}) {
  const out = [];
  let hosts = [];
  try {
    hosts = await page.evaluate((max) => {
      const res = []; const seen = new Set();
      for (const nav of document.querySelectorAll('header, nav, [role="navigation"], [role="banner"]')) {
        for (const el of nav.querySelectorAll('li, div, span, button, a')) {
          if (res.length >= max) break;
          const r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 10 || r.top > 300) continue;
          const hid = [...el.children].find((c) => { const cs = getComputedStyle(c); return (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') && c.querySelectorAll('a').length >= 2; });
          if (!hid || seen.has(hid)) continue;
          seen.add(hid);
          el.setAttribute('data-sb-dd', String(res.length)); hid.setAttribute('data-sb-ddm', String(res.length));
          res.push({ i: res.length, label: ((el.innerText || '').trim().split('\n')[0] || el.getAttribute('aria-label') || '').slice(0, 60) });
        }
      }
      return res;
    }, max);
  } catch { return out; }
  for (const h of hosts) {
    try {
      await page.locator(`[data-sb-dd="${h.i}"]`).first().hover({ timeout: 1200, force: true });
      await sleep(180);
      const info = await page.evaluate((i) => {
        const m = document.querySelector(`[data-sb-ddm="${i}"]`); const host = document.querySelector(`[data-sb-dd="${i}"]`);
        if (!m) return null; const cs = getComputedStyle(m);
        const visible = cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0' && m.getClientRects().length > 0;
        const links = [...m.querySelectorAll('a')].slice(0, 60).map((a) => ({ text: (a.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 100), href: a.href }));
        const a = host.getBoundingClientRect(), b = m.getBoundingClientRect();
        return { visible, text: (m.innerText || m.textContent || '').trim().slice(0, 3000), links, box: { x: Math.min(a.left, b.left), y: Math.min(a.top, b.top), x2: Math.max(a.right, b.right), y2: Math.max(a.bottom, b.bottom) }, style: { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, padding: cs.padding, minWidth: cs.minWidth } };
      }, h.i);
      if (info && info.visible) {
        let shot = null;
        try {
          const vp = page.viewportSize(); const pad = 16;
          const clip = { x: Math.max(0, info.box.x - pad), y: Math.max(0, info.box.y - pad) }; clip.width = Math.min(vp.width - clip.x, info.box.x2 - info.box.x + pad * 2); clip.height = Math.min(vp.height - clip.y, info.box.y2 - info.box.y + pad * 2);
          if (dir && clip.width > 20 && clip.height > 20) { const f = path.join(dir, `${slug}-dropdown-${h.i + 1}.png`); await ensureDir(dir); await page.screenshot({ path: f, clip }); shot = f; }
        } catch {}
        out.push({ label: h.label, text: info.text, links: info.links, style: info.style, screenshot: shot });
      }
      await page.mouse.move(1, 1); await sleep(80);
    } catch (e) { log.debug('dropdown', h.i, String(e.message).split('\n')[0]); }
  }
  // Portals may mount outside <header>, or reuse a hidden floating node.
  if (!portals || out.length >= max) return out;
  await page.evaluate(() => scrollTo({top:0,behavior:'instant'})).catch(() => {});
  const triggers = await page.evaluate((dry) => {
    const nodes = document.querySelectorAll(':is(header,nav,[role=banner],[role=navigation]) :is(button,[role=button],[aria-haspopup])');
    if (dry) [...nodes].forEach((el,i) => { if (!el.hasAttribute('data-sb-id')) el.dataset.sbId = String(100000+i); });
    return [...nodes].filter(el => el.hasAttribute('data-sb-id') && !el.closest('a[href],form') && !el.disabled &&
      el.getClientRects().length && el.getBoundingClientRect().top < 300 && !el.matches('[role=tab],[role=switch]'))
      .map(el => ({ id: Number(el.dataset.sbId), label: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0,80),
        menu: el.matches('[aria-haspopup=menu],[aria-expanded],[aria-controls],[data-state=closed]') || !!el.querySelector('svg') }));
  }, !dir).catch(() => []);
  const inspect = (before) => page.evaluate((before) => {
    const visible = el => {
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth &&
        el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && !el.closest('[aria-hidden=true]');
    };
    const links = [...document.querySelectorAll('a[href]')].filter(a => /^https?:/.test(a.href) && visible(a));
    if (before) { window.__sbMenuLinks = new Map(links.map(a => [a,a.href])); return; }
    const fresh = links.filter(a => window.__sbMenuLinks?.get(a) !== a.href);
    const panels = new Map();
    for (const a of fresh) {
      for (let p = a.parentElement; p && p !== document.body; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (p.parentElement !== document.body && !p.matches('[role=menu],[role=listbox],[data-radix-navigation-menu-viewport], [popover]') &&
            !['absolute','fixed'].includes(c.position)) continue;
        if (p.matches('header,main,footer,[role=banner]') || p.querySelector('header,main,footer')) break;
        if (!panels.has(p)) panels.set(p, []);
        panels.get(p).push(a);
      }
    }
    const [panel, items] = [...panels].sort((a,b) => b[1].length-a[1].length)[0] || [];
    if (!panel || items.length < 2) return null;
    const cs = getComputedStyle(panel);
    return { portal:true, links:items.slice(0,60).map(a => ({href:a.href,text:(a.innerText || a.getAttribute('aria-label') || a.href).trim().slice(0,128)})),
      text:panel.innerText.slice(0,3000), style:{bg:cs.backgroundColor, color:getComputedStyle(items[0]).color,
        shadow:cs.boxShadow, radius:cs.borderRadius, width:Math.round(panel.getBoundingClientRect().width)} };
  }, before);
  const started = Date.now();
  for (const {id,label,menu} of triggers.slice(0,12)) {
    if (Date.now() - started > 7000 || out.length >= max) break;
    if (!label || DANGER.test(label) || /theme|mode|search|sign |log in|start|demo|contact|download|язык|тем[уа]/i.test(label) || out.some(d => d.label === label)) continue;
    const trigger = page.locator('[data-sb-id="' + id + '"]').first();
    let clicked = false;
    try {
      await inspect(true);
      // Give delayed hover handlers time to mount before a click can close the panel again.
      const expanded = () => trigger.getAttribute('aria-expanded',{timeout:300}).then(v => v === 'true', () => false);
      const readPanel = async () => {
        await sleep(260);
        let panel = await inspect(false);
        if (!panel && (menu || await expanded())) {
          await sleep(330);
          panel = await inspect(false);
        }
        return panel;
      };
      await trigger.hover({timeout:1500});
      let result = await readPanel();
      if (!result && clicks && !await expanded() && (menu || /products?|platform|solutions?|resources?|developers?|company|learn|more|menu|продукт|решения|ресурсы|меню/i.test(label))) {
        await trigger.click({timeout:1100});
        clicked = true;
        result = await readPanel();
      }
      if (result) {
        let screenshot = null;
        if (dir) {
          await ensureDir(dir);
          const file = path.join(dir, slug + '-portal-' + id + '.png');
          if (await page.screenshot({path:file,timeout:2500}).catch(() => null)) screenshot = file;
        }
        out.push({...result, label, triggerId:id, screenshot});
      }
    } catch (e) { log.debug('menu',id,String(e.message).split('\n')[0]); }
    finally {
      await page.mouse.move(1,1).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await sleep(130);
      if (clicked && await trigger.getAttribute('aria-expanded',{timeout:300}).catch(() => null) === 'true')
        await trigger.click({timeout:400}).catch(() => {});
    }
  }
  return out;
}

async function guardedClick(page, id, startUrl, discoveredRoutes = null) {
  const loc = page.locator(`[data-sb-id="${id}"]`).first();
  if (!(await loc.isVisible().catch(() => false))) return 'skip';
  try {
    await loc.click({ timeout: 700, force: true });
  } catch {
    // Sticky header / off-viewport / animated wrapper blocked Playwright pointer click — fall back to DOM click
    const ok = await page.evaluate((i) => {
      const el = document.querySelector(`[data-sb-id="${i}"]`);
      if (!el || !el.isConnected) return false;
      try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); el.click(); return true; } catch { return false; }
    }, id).catch(() => false);
    if (!ok) return 'skip';
  }
  await sleep(220);
  const now = page.url();
  if (now.split('#')[0] !== startUrl.split('#')[0]) {
    if (discoveredRoutes && /^https?:/i.test(now) && !discoveredRoutes.includes(now)) discoveredRoutes.push(now);
    try { await page.goBack({ timeout: 15000 }); await sleep(200); } catch {}
    return false;
  }
  return true;
}

export async function probeInteractions(page, interactive, { budgetMs = 25000 } = {}) {
  const t0 = Date.now(); const res = { tabs: [], tabGroups: [], expand: [], details: [], discoveredRoutes: [] };
  const startUrl = page.url();
  page.on('popup', (p) => p.close().catch(() => {}));
  // tab groups (role="tab", Webflow/Radix tabs, and rows of buttons with one active): click each tab and diff the main area.
  // Content tabs -> the text/structure that appears; filters -> which item headings stay visible; SPA nav tabs -> discoveredRoutes.
  const groups = new Map();
  for (const t of interactive.filter((x) => x.kind === 'tab')) { const g = t.group || 'g0'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
  let gn = 0;
  for (const [g, tabs] of groups) {
    if (++gn > 8 || Date.now() - t0 > budgetMs) break;
    const ids = tabs.map((t) => t.id);
    const region = () => page.evaluate((ids) => window.__sb && window.__sb.region ? window.__sb.region(ids) : null, ids).catch(() => null);
    const base = await region();
    if (!base) continue;
    const baseSet = new Set(base.lines);
    const active = tabs.find((t) => t.active) || tabs[0];
    const rec = { group: g, labels: tabs.map((t) => t.text), active: active.text, heuristic: !!active.heur, baseHeads: base.heads.slice(0, 300), items: [] };
    const originalPanel = await page.evaluate(id => window.__sb?.tabPanel(id), active.id).catch(() => null);
    let navigatedAway = false;
    for (const t of tabs.slice(0, 16)) {
      if (Date.now() - t0 > budgetMs) break;
      try {
        if (t !== active) {
          const clk = await guardedClick(page, t.id, startUrl, res.discoveredRoutes);
          if (clk === 'skip') continue;
          if (clk === false) { navigatedAway = true; break; }
          await sleep(260);
        }
        const p = t === active ? originalPanel : await page.evaluate((id) => window.__sb && window.__sb.tabPanel ? window.__sb.tabPanel(id) : null, t.id).catch(() => null);
        const snap = t === active ? base : await region();
        if (!snap) continue;
        const now = new Set(snap.lines);
        const added = snap.lines.filter((l) => !baseSet.has(l));
        const gone = base.lines.filter((l) => !now.has(l)); const removed = gone.length;
        rec.items.push({
          id: t.id,
          label: (p && p.label) || t.text,
          active: t === active,
          panel: p && p.text ? p.text.slice(0, 5000) : '',
          panelId: p?.panelId, panelDom: p?.dom, panelImages: p && Array.isArray(p.images) ? p.images : undefined,
          added: added.join('\n').slice(0, 5000),
          addedLines: added.length,
          removed,
          removedText: gone.join('\n').slice(0, 5000),
          heads: snap.heads.slice(0, 300),
        });
      } catch (e) { log.debug('tab', t.id, String(e.message).split('\n')[0]); }
    }
    if (navigatedAway) {
      // Check if SPA routes were recorded by history hooks too
      const extra = await page.evaluate(() => (window.__sbRoutes ? window.__sbRoutes() : [])).catch(() => []);
      for (const r of extra) if (!res.discoveredRoutes.includes(r)) res.discoveredRoutes.push(r);
      return res;
    }
    if (active) { try { await page.locator(`[data-sb-id="${active.id}"]`).first().click({ timeout: 1500, force: true }); await sleep(200); } catch {} }
    if (rec.items.some((x) => !x.active && (x.addedLines || x.removed || x.panel || x.panelImages?.length || x.panelDom))) res.tabGroups.push(rec);
  }
  // aria-expanded accordions / dropdowns
  for (const x of interactive.filter((i) => i.kind === 'expand' && i.expanded === 'false').slice(0, 24)) {
    if (Date.now() - t0 > budgetMs) break;
    try {
      const clk = await guardedClick(page, x.id, startUrl, res.discoveredRoutes);
      if (clk === 'skip') continue;
      if (clk === false) return res;
      await sleep(150);
      const r = await page.evaluate((id) => window.__sb.expandedText(id), x.id);
      if (r && r.text) res.expand.push({ id: x.id, area: x.area, label: r.label || x.text, text: r.text });
    } catch (e) { log.debug('expand', x.id, String(e.message).split('\n')[0]); }
  }
  // <details>
  try { res.details = await page.evaluate(() => window.__sb.openDetails()); } catch {}
  try {
    const spa = await page.evaluate(() => (window.__sbRoutes ? window.__sbRoutes() : []));
    for (const r of spa) if (!res.discoveredRoutes.includes(r)) res.discoveredRoutes.push(r);
  } catch {}
  return res;
}

// Buttons that open overlays (cart drawer, modal, popup): click, diff visible overlays, screenshot, close.
const DANGER = /удал|delete|remove|выйти|выход|log ?out|sign ?out|оплат|\bpay\b|buy|купить|заказать|оформить|checkout|подписаться|subscribe|отправить|\bsend\b|submit|сохранить|\bsave\b/i;
const LIKELY = /корзин|cart|bag|меню|menu|фильтр|filter|поиск|search|вайп|wipe|расписан|schedule|подробн|details|info|инфо|войти|login|sign ?in|контакт|contact|заявк|call|видео|video|play|галере|gallery|share|подел/i;
export async function probeDialogs(page, interactive, dir, slug, { max = 8, budgetMs = 20000, skip = null } = {}) {
  const t0 = Date.now(); const out = [];
  const startUrl = page.url();
  const sigCount = new Map(); for (const x of interactive) sigCount.set(x.sig, (sigCount.get(x.sig) || 0) + 1);
  const seen = new Set();
  const cands = interactive
    .filter((x) => (x.kind === 'button' || x.kind === 'expand') && x.tag !== 'input' && x.area !== 'footer' && (sigCount.get(x.sig) || 0) <= 2 && !DANGER.test(x.text || ''))
    .filter((x) => { const k = x.sig + '|' + x.text; if (seen.has(k) || (skip && skip.has(k))) return false; seen.add(k); return true; })
    .sort((a, b) => (LIKELY.test(b.text || '') ? 1 : 0) - (LIKELY.test(a.text || '') ? 1 : 0))
    .slice(0, max);
  let n = 0;
  for (const it of cands) {
    if (Date.now() - t0 > budgetMs) break;
    if (skip) skip.add(it.sig + '|' + it.text);
    try {
      const before = await page.evaluate(() => window.__sb.overlays()).catch(() => null);
      if (!before) break;
      const was = new Set(before.map((o) => o.id));
      const clk = await guardedClick(page, it.id, startUrl);
      if (clk === 'skip') continue;
      if (clk === false) break; // navigated away: in-page helpers are gone
      await sleep(450);
      const after = await page.evaluate(() => window.__sb.overlays()).catch(() => []);
      const fresh = after.filter((o) => !was.has(o.id));
      if (fresh.length) {
        const vp = page.viewportSize() || { width: 1440, height: 900 };
        const backdrop = fresh.find((o) => !o.text && o.rect[2] >= vp.width * 0.9 && o.rect[3] >= vp.height * 0.9);
        const main = fresh.filter((o) => o !== backdrop && (o.text || o.panel));
        if (main.length) {
          const file = path.join(dir, `${slug}-dialog-${++n}.png`);
          await ensureDir(dir);
          await page.screenshot({ path: file, animations: 'disabled' }).catch(() => {});
          out.push({ trigger: it.text, triggerId: it.id, area: it.area, screenshot: file, backdrop: backdrop ? { bg: backdrop.bg, blur: backdrop.blur } : null, overlays: main.slice(0, 2) });
        }
      }
      if (fresh.length) {
        await page.keyboard.press('Escape').catch(() => {});
        await sleep(300);
        let still = (await page.evaluate(() => window.__sb.overlays()).catch(() => [])).filter((o) => !was.has(o.id));
        if (still.length) {
          await page.evaluate((ids) => {
            for (const id of ids) {
              const el = document.querySelector('[data-sb-ov="' + id + '"]'); if (!el) continue;
              const b = [...el.querySelectorAll('button, [role="button"], a')].find((x) => /close|закры|отмен|cancel|^\s*[×✕✖x]\s*$/i.test((x.getAttribute('aria-label') || '') + ' ' + (x.getAttribute('title') || '') + ' ' + (x.innerText || '')));
              if (b) b.click();
            }
          }, still.map((o) => o.id)).catch(() => {});
          await sleep(300);
          still = (await page.evaluate(() => window.__sb.overlays()).catch(() => [])).filter((o) => !was.has(o.id));
        }
        if (still.length) { await page.mouse.click(5, 5).catch(() => {}); await sleep(300); still = (await page.evaluate(() => window.__sb.overlays()).catch(() => [])).filter((o) => !was.has(o.id)); }
        if (still.length) break; // could not close — stop here rather than probe a covered page
      }
    } catch (e) { log.debug('dialog', it.id, String(e.message).split('\n')[0]); }
  }
  return out;
}

// canvas / WebGL: element screenshot with everything else hidden -> static fallback image for the clone
export async function snapshotCanvases(page, media, fileFor, { max = 4 } = {}) {
  const out = [];
  const list = (media || []).map((m, i) => ({ m, i })).filter(({ m }) => (m.type === 'canvas' || (m.type === 'video' && !m.poster) || (m.type === 'iframe' && m.sameOrigin)) && m.w >= 40 && m.h >= 30).slice(0, max);
  for (const { i, m } of list) {
    const loc = page.locator(`[data-sb-media="${i}"]`).first();
    let playback;
    try {
      if (m.type === 'iframe' && !await loc.evaluate(el => !!el.contentDocument, null, {timeout: 500})) continue;
      if (m.type === 'video') {
        playback = await loc.evaluate(async el => {
          const prev = { time: el.currentTime, paused: el.paused };
          el.pause();
          if (el.readyState >= 1 && el.currentTime > 0) el.currentTime = 0;
          else if (el.readyState === 0) el.preload = 'auto';
          for (let n = 0; n < 20 && (el.seeking || el.readyState < 2); n++) await new Promise(r => setTimeout(r, 50));
          return { ...prev, ready: el.readyState >= 2 };
        }, null, {timeout: 1500});
        if (!playback.ready) continue;
      }
      await page.evaluate((i) => {
        const el = document.querySelector('[data-sb-media="' + i + '"]'); if (!el) return;
        const st = document.createElement('style'); st.id = '__sb_cv';
        st.textContent = 'html,body{background:transparent!important}*{visibility:hidden!important}[data-sb-media="' + i + '"]{visibility:visible!important}';
        document.head.appendChild(st);
      }, i);
      await sleep(120);
      const file = fileFor(i);
      await ensureDir(path.dirname(file));
      await page.locator(`[data-sb-media="${i}"]`).first().screenshot({ path: file, omitBackground: true, timeout: 8000 });
      out.push({ index: i, file });
    } catch (e) { log.debug(m.type, i, String(e.message).split('\n')[0]); }
    finally {
      if (playback) await loc.evaluate((el, prev) => {
        if (prev.time) el.currentTime = prev.time;
        if (!prev.paused) el.play().catch(() => {});
      }, playback, {timeout:500}).catch(() => {});
      await page.evaluate(() => { const st = document.getElementById('__sb_cv'); if (st) st.remove(); }).catch(() => {}); }
  }
  return out;
}

export async function probeBurger(page, file) {
  try {
    const id = await page.evaluate(() => window.__sb && window.__sb.findBurger());
    if (!id) return null;
    const startUrl = page.url();
    const before = await page.evaluate(() => window.__sb.visibleLinks()).catch(() => []);
    await page.locator(`[data-sb-id="${id}"]`).first().click({ timeout: 2000, force: true });
    await sleep(600);
    if (page.url().split('#')[0] !== startUrl.split('#')[0]) { try { await page.goBack(); } catch {} return null; }
    await ensureDir(path.dirname(file));
    await page.screenshot({ path: file, animations: 'disabled' });
    const text = await page.evaluate(() => window.__sb.menuText());
    const menu = await page.evaluate((b) => window.__sb.menuLinks(b), before).catch(() => null);
    return { id, screenshot: file, text, links: (menu && menu.links) || [], style: (menu && menu.style) || null };
  } catch (e) { log.debug('burger', String(e.message).split('\n')[0]); return null; }
}

// Multi-frame animation filmstrip (t0 -> t1 -> t2 -> ...) for complex animations, hover transitions, or canvas effects.
export async function captureAnimationStrip(page, outPrefix, { selector = null, clip = null, frames = 5, intervalMs = 120 } = {}) {
  const out = [];
  await ensureDir(path.dirname(outPrefix));
  for (let i = 0; i < frames; i++) {
    const file = `${outPrefix}-f${i + 1}.png`;
    try {
      if (selector) await page.locator(selector).first().screenshot({ path: file, animations: 'allow', timeout: 5000 });
      else if (clip) await page.screenshot({ path: file, clip, animations: 'allow', timeout: 5000 });
      else await page.screenshot({ path: file, animations: 'allow', timeout: 5000 });
      out.push({ frame: i + 1, tMs: i * intervalMs, file });
    } catch (e) { log.debug('anim-strip', i, String(e.message).split('\n')[0]); break; }
    if (i + 1 < frames) await sleep(intervalMs);
  }
  return out;
}

