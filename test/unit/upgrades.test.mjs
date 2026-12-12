// Unit tests for v2.2 upgrades inspired by Uncage, website-cloner, design-clone, and node-website-scraper:
// - multi-probe sitemap + priority ranking + glob filters + explicit --pages
// - inline 2-tab switchers, normalized label matching, tab overflow lines, active nav usePathname
// - full CSS animations (delay/direction/fill-mode/multi-animation), transform-origin, balanced @keyframes, @property, smooth scroll
// - group-hover / focus-visible / active states & beforeWrite plugin hook
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { parseSitemapXml, sitemapEntries } from '../../src/crawl/robots.mjs';
import { globToRegExp, passesUrlFilters, parseExplicitPages, rankCrawlCandidates, isEligibleCandidate, parseCspSummary } from '../../src/crawl/policy.mjs';
import { extractKeyframesFromCss, extractCssProperties, analyzeCss } from '../../src/analyze/css.mjs';
import { createTw } from '../../src/analyze/tailwind.mjs';
import { buildGlobalsCss } from '../../src/output/theme.mjs';
import { enhanceSection, INTERACTIVE_FILES } from '../../src/output/interactive.mjs';
import { writeProject, iconsFile, pageFile } from '../../src/output/project.mjs';
import { detectSections } from '../../src/analyze/sections.mjs';
import { buildSite } from '../../src/analyze/site.mjs';
import { FIXERS } from '../../src/verify/build.mjs';
import { Hooks } from '../../src/core/hooks.mjs';
import { MCP_TOOLS } from '../../src/server/mcp.mjs';

test('sitemap: parseSitemapXml handles urlset priority, CDATA, and sitemapindex + multi-probe tombstone fallback', async () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc><![CDATA[https://example.com/pricing]]></loc><priority>0.9</priority></url>
    <url><loc>https://example.com/about</loc><priority>0.6</priority></url>
  </urlset>`;
  const parsed = parseSitemapXml(xml);
  assert.equal(parsed.isIndex, false);
  assert.equal(parsed.urls.length, 2);
  assert.equal(parsed.urls[0].url, 'https://example.com/pricing');
  assert.equal(parsed.urls[0].priority, 0.9);

  // Tombstone 200 on /sitemap.xml -> falls back to /sitemap-0.xml
  const mockReq = {
    async get(u) {
      if (u.endsWith('/sitemap.xml')) return { ok: () => true, text: async () => '<urlset></urlset>' };
      if (u.endsWith('/sitemap-0.xml')) return { ok: () => true, text: async () => xml };
      return { ok: () => false, text: async () => '' };
    },
  };
  const entries = await sitemapEntries(mockReq, ['https://example.com/sitemap.xml'], 50);
  assert.deepEqual(entries.map((e) => e.url), ['https://example.com/pricing', 'https://example.com/about']);
});

test('crawl policy: rankCrawlCandidates, glob filters, explicit --pages, priorityOnly, and CSP summary', () => {
  assert.ok(globToRegExp('*/docs/*').test('https://a.com/docs/intro'));
  assert.equal(passesUrlFilters('https://a.com/blog/post', ['*/docs/*'], []), false);
  assert.equal(passesUrlFilters('https://a.com/docs/intro', ['*/docs/*'], ['*/docs/secret']), true);
  assert.equal(passesUrlFilters('https://a.com/docs/secret', ['*/docs/*'], ['*/docs/secret']), false);

  const explicit = parseExplicitPages('/,/pricing, /about/', 'https://site.test');
  assert.deepEqual(explicit, ['https://site.test/', 'https://site.test/pricing', 'https://site.test/about']);

  const cands = [
    { url: 'https://a.com/footer', depth: 1, prio: 2, isNavigation: false, inboundLinks: 1, order: 1 },
    { url: 'https://a.com/nav', depth: 1, prio: 0, isNavigation: true, inboundLinks: 3, order: 2 },
    { url: 'https://a.com/', depth: 0, prio: -1, isSeed: true, order: 0 },
    { url: 'https://a.com/manual', depth: 1, prio: 0, isExplicit: true, order: 3 },
  ].sort(rankCrawlCandidates);
  assert.deepEqual(cands.map((c) => c.url), ['https://a.com/', 'https://a.com/manual', 'https://a.com/nav', 'https://a.com/footer']);

  assert.equal(isEligibleCandidate(cands[3], { maxDepth: 2, priorityOnly: true }), false);
  assert.equal(isEligibleCandidate(cands[2], { maxDepth: 2, priorityOnly: true }), true);

  const csp = parseCspSummary("default-src 'self'; script-src 'none'; img-src * data:");
  assert.ok(csp.restrictive.includes("script-src: 'none'"));
});

test('CSS animations: balanced @keyframes extraction without mid-block truncation + @property rules', () => {
  const longKf = `@keyframes pulseGlow { 0% { opacity: 0.2; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1.05); } 100% { opacity: 0.2; transform: scale(0.95); } }`;
  const propRule = `@property --angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }`;
  const css = `${propRule}\n@-webkit-keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }\n${longKf}`;
  const kfs = extractKeyframesFromCss(css);
  assert.ok(kfs.pulseGlow && kfs.pulseGlow.endsWith('}'));
  assert.ok(kfs.spin && kfs.spin.startsWith('@keyframes spin'));
  const props = extractCssProperties(css);
  assert.equal(props.length, 1);
  assert.equal(props[0].name, '--angle');

  const analyzed = analyzeCss([{ url: 'https://a.com/app.css', text: css }], []);
  assert.ok(analyzed.keyframes.pulseGlow);
  assert.equal(analyzed.cssProperties.length, 1);
});

test('Tailwind animations, transform-origin, and hover/group-hover/focus-visible/active states', () => {
  const tw = createTw({ colorMap: { '#2563eb': 'primary' }, fontMap: {}, shadowMap: {}, keyframes: { float: '@keyframes float { 0% { transform: translateY(0); } 100% { transform: translateY(-8px); } }' } });
  const node = {
    t: 'div',
    r: [0, 0, 100, 100],
    s: {
      animation: 'float | 3s | ease-in-out | infinite | 200ms | alternate | both | running',
      'transform-origin': '0% 50%',
    },
  };
  const g = tw.groups(node, {}, {}, null);
  assert.equal(g.animation, 'animate-[float_3s_ease-in-out_200ms_infinite_alternate_both]');
  assert.equal(g.origin, 'origin-left');

  const multiNode = {
    t: 'div',
    r: [0, 0, 100, 100],
    s: { animation: 'fadeIn, float | 0.5s, 3s | ease, linear | 1, infinite | 0s, 0.5s | normal, alternate | both, none | running, running' },
  };
  const mg = tw.groups(multiNode, {}, {}, null);
  assert.match(mg.animation, /\[animation:fadeIn_0\.5s_ease_both,_float_3s_linear_0\.5s_infinite_alternate\]/);

  assert.equal(tw.stateCls({ color: [null, '#2563eb'], scale: [null, '1.05'] }, 'group-hover'), 'group-hover:text-primary group-hover:scale-[1.05]');
  assert.equal(tw.stateCls({ outline: [null, '2px solid #2563eb'] }, 'focus-visible'), 'focus-visible:[outline:2px_solid_#2563eb]');
  assert.equal(tw.stateCls({ opacity: [null, '0.8'] }, 'active'), 'active:opacity-[0.8]');
});

test('buildGlobalsCss: emits @property, --animate-* tokens, all used keyframes, and smooth scroll', () => {
  const css = buildGlobalsCss({
    tokens: {
      colors: [],
      fontMap: {},
      fonts: { all: [] },
      shadows: [],
      cssProperties: ['@property --angle { syntax: "<angle>"; initial-value: 0deg; inherits: false; }'],
      animations: [{ name: 'float', value: 'float 3s ease-in-out infinite alternate' }],
      keyframes: { float: '@keyframes float { 0% { transform: translateY(0); } 100% { transform: translateY(-6px); } }' },
      smoothScroll: true,
      roles: { background: '#ffffff', foreground: '#111111' },
    },
    keyframesUsed: new Set(['float']),
    crawl: { fonts: [] },
  });
  assert.match(css, /@property --angle/);
  assert.match(css, /--animate-float: float 3s ease-in-out infinite alternate;/);
  assert.match(css, /@keyframes float/);
  assert.match(css, /html \{\n  scroll-behavior: smooth;\n\}/);
});

test('enhanceSection: inline 2-tab switcher (Monthly/Yearly) without .map() + overflow lines', () => {
  const PRICING = [
    'export function PricingSection() {',
    '  return (',
    '    <section>',
    '      <div className="flex gap-2">',
    '        <button type="button" className="px-4 bg-black text-white">Месяц</button>',
    '        <button type="button" className="px-4 bg-gray-200 text-black">Год</button>',
    '      </div>',
    '      <div className="mt-6">',
    '        <p className="text-3xl">$29 / мес</p>',
    '      </div>',
    '    </section>',
    '  );',
    '}',
    '',
  ].join('\n');
  const groups = [{
    labels: ['Месяц', 'Год'],
    heuristic: true,
    items: [
      { label: 'Месяц', active: true, panel: '', added: '', removedText: '' },
      { label: 'Год', active: false, panel: '', added: '$24 / мес\nЭкономия 20%', removedText: '$29 / мес' },
    ],
  }];
  const out = enhanceSection(PRICING, { data: [] }, { tabGroups: groups });
  assert.equal(out.client, true);
  assert.match(out.code, /^'use client';/);
  assert.match(out.code, /const \[tab, setTab\] = useState\(0\);/);
  assert.match(out.code, /onClick=\{\(\) => setTab\(0\)\}/);
  assert.match(out.code, /onClick=\{\(\) => setTab\(1\)\}/);
  assert.match(out.code, /tab === 0 \? "px-4 bg-black text-white" : "px-4 bg-gray-200 text-black"/);
  assert.match(out.code, /tabPanels\[tab\]\[0\]/);
  assert.match(out.code, /tabPanels\[tab\]\.slice\(1\)/);
});

test('enhanceSection: global Header active nav highlighting via usePathname()', () => {
  const HEADER = [
    "import Link from 'next/link';",
    '',
    'const navLinks = [];',
    '',
    'export function Header() {',
    '  return (',
    '    <header>',
    '      <nav className="flex gap-4">',
    '        {navLinks.map((item, i) => (',
    '          <Link key={i} href={item.href} className={`px-3 ${item.textColorClass}`}>{item.text}</Link>',
    '        ))}',
    '      </nav>',
    '    </header>',
    '  );',
    '}',
    '',
  ].join('\n');
  const render = {
    data: [{
      name: 'navLinks',
      fields: ['href', 'textColorClass', 'text'],
      rows: [
        { href: '/', textColorClass: 'text-primary font-bold', text: 'Главная' },
        { href: '/pricing', textColorClass: 'text-muted', text: 'Тарифы' },
        { href: '/about', textColorClass: 'text-muted', text: 'О нас' },
      ],
    }],
  };
  const out = enhanceSection(HEADER, render, { isHeader: true, knownRoutes: ['/', '/pricing', '/about'] });
  assert.equal(out.client, true);
  assert.match(out.code, /import \{ usePathname \} from 'next\/navigation';/);
  assert.match(out.code, /const pathname = usePathname\(\);/);
  assert.match(out.code, /pathname === item\.href \? "text-primary font-bold" : "text-muted"/);
  assert.match(out.code, /aria-current=\{pathname === item\.href \? "page" : undefined\}/);
});

test('AnimateOnScroll: supports blur-in, zoom-out, flip-up, distance, and prefers-reduced-motion', () => {
  const src = INTERACTIVE_FILES['components/interactive/AnimateOnScroll.tsx'];
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /'blur-in'/);
  assert.match(src, /'zoom-out'/);
  assert.match(src, /'flip-up'/);
  assert.match(src, /distance\?: number/);
});

test('writeProject: invokes beforeWrite plugin hook on generated files & MCP clone_site supports multi-page defaults', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sb-proj-hook-'));
  try {
    const hooks = new Hooks();
    const seen = [];
    hooks.use({
      name: 'test-before-write',
      beforeWrite(text, { file }) {
        seen.push(file);
        return file === 'app/globals.css' ? text + '\n/* custom-hook */\n' : text;
      },
    });
    await writeProject({
      origin: 'https://example.com',
      tokens: { colors: [], fontMap: {}, fonts: { all: [] }, shadows: [], roles: { background: '#fff', foreground: '#000' } },
      pages: [],
      components: [],
      globals: [],
      icons: [],
      crawl: { fonts: [], assets: { saved: [] } },
    }, dir, { hooks });
    assert.ok(seen.includes('app/globals.css'));
    const globals = await fsp.readFile(path.join(dir, 'project', 'app', 'globals.css'), 'utf8');
    assert.match(globals, /\/\* custom-hook \*\//);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }

  const cloneTool = MCP_TOOLS.find((t) => t.name === 'clone_site');
  assert.equal(cloneTool.inputSchema.properties.maxPages.default, 5);
  assert.ok(cloneTool.inputSchema.properties.pages);
  assert.ok(cloneTool.inputSchema.properties.priorityOnly);
});

test('detectSections: unwraps display:contents containers whose bounding rect is 0x0 (Framer/React shells)', () => {
  const hero = { i: 4, t: 'section', r: [0, 64, 1440, 800], s: {}, k: [] };
  const pricing = { i: 5, t: 'section', r: [0, 864, 1440, 700], s: {}, k: [] };
  const main = { i: 3, t: 'main', r: [0, 64, 1440, 1500], s: { display: 'flex' }, k: [hero, pricing] };
  const contentsWrap = { i: 2, t: 'div', r: [0, 0, 0, 0], s: { display: 'contents' }, k: [main] };
  const header = { i: 6, t: 'header', r: [0, 0, 1440, 64], s: {}, k: [] };
  const footer = { i: 7, t: 'footer', r: [0, 1564, 1440, 300], s: {}, k: [] };
  const body = { i: 1, t: 'body', r: [0, 0, 1440, 1864], s: {}, k: [header, contentsWrap, footer] };
  const secs = detectSections(body, 900);
  assert.deepEqual(secs.map((n) => n.i), [6, 4, 5, 7]);
});

test('Tailwind: negative grid lines emit -col-end-1 (not col-end--1) and row-span-full skips frozen px height', () => {
  const tw = createTw({ colorMap: {}, fontMap: {}, shadowMap: {}, vh: 900 });
  const divider = { t: 'div', r: [0, 0, 1152, 1], s: { 'grid-column': '2 / -1', 'grid-row': '2 / auto', h: 1 } };
  const dividerCls = Object.values(tw.groups(divider, {}, {}, null)).filter(Boolean).join(' ');
  assert.ok(dividerCls.includes('col-start-2'), dividerCls);
  assert.ok(dividerCls.includes('-col-end-1'), dividerCls);
  assert.ok(!dividerCls.includes('col-end--1'), dividerCls);

  const rail = { t: 'div', r: [0, 0, 40, 10288], s: { 'grid-column': '1 / auto', 'grid-row': '1 / -1', w: 40, h: 10288 } };
  const railCls = Object.values(tw.groups(rail, {}, {}, null)).filter(Boolean).join(' ');
  assert.ok(railCls.includes('row-span-full'), railCls);
  assert.ok(!railCls.includes('h-[10288px]'), railCls);
});

test('iconsFile & FIXERS: strips invalid non-SVG attributes (size="22") and avoids duplicate {...props}', async () => {
  const code = iconsFile({
    icons: [
      { name: 'Logo', jsx: '<svg height="22" viewBox="0 0 40 20" size="22" width="40" {...props}><path d="M0 0h40v20H0z" /></svg>' },
      { name: 'SelfClose', jsx: '<svg viewBox="0 0 24 24" size="16" />' },
    ],
  });
  assert.ok(!code.includes('size="22"'), code);
  assert.ok(!code.includes('size="16"'), code);
  assert.equal((code.match(/\{\.\.\.props\}/g) || []).length, 2, code);
  assert.ok(code.includes('{...props} />'), code);

  const fixer = FIXERS.find((f) => f.id === 'invalid-jsx-prop');
  assert.ok(fixer);
  const err = { file: 'components/icons.tsx', message: "Property 'size' does not exist on type 'SVGProps<SVGSVGElement>'." };
  assert.equal(fixer.match(err), true);
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sb-fix-svg-'));
  try {
    await fsp.mkdir(path.join(dir, 'components'), { recursive: true });
    await fsp.writeFile(path.join(dir, 'components/icons.tsx'), '<svg size="22" viewBox="0 0 10 10" />');
    const changed = await fixer.apply(dir, [err], { write: (rel, txt) => fsp.writeFile(path.join(dir, rel), txt) });
    assert.deepEqual(changed, ['components/icons.tsx']);
    const after = await fsp.readFile(path.join(dir, 'components/icons.tsx'), 'utf8');
    assert.equal(after, '<svg viewBox="0 0 10 10" />');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('pageFile: preserves flex/grid layoutWrap with main.contents and paints dark subpage pageBg', () => {
  const home = { raw: { pageBg: '#ffffff', meta: {} }, blocks: [] };
  const darkSub = { raw: { pageBg: '#1b1b1d', meta: { title: 'Dark Docs' } }, blocks: [{ comp: { name: 'Hero', file: 'components/sections/Hero.tsx' }, wrap: [] }] };
  const site = {
    home,
    tokens: { pageBg: '#ffffff' },
    layoutWrap: [{ tag: 'div', cls: 'flex flex-col xl:flex-row grow' }],
    layoutMain: null,
  };
  const homeCode = pageFile(site, home);
  assert.match(homeCode, /<main className="contents">/);
  const subCode = pageFile(site, darkSub);
  assert.match(subCode, /<main className="contents">/);
  assert.match(subCode, /background-color:#1b1b1d!important/);
});

test('enhanceSection: wires multiple inline <li role="tab"> lists, mixed inline+.map() tabs, and cta tab arrays', () => {
  // 1. Multiple inline <li role="tab"> (Docusaurus / Playwright docs)
  const docCode = [
    'export function Docs() {',
    '  return (',
    '    <div>',
    '      <ul role="tablist">',
    '        <li role="tab" aria-selected="true" className="text-primary">npm</li>',
    '        <li role="tab" aria-selected="false" className="text-muted">yarn</li>',
    '      </ul>',
    '      <div role="tabpanel"><code>npm init playwright</code></div>',
    '      <ul role="tablist">',
    '        <li role="tab" aria-selected="true" className="text-primary">npm</li>',
    '        <li role="tab" aria-selected="false" className="text-muted">yarn</li>',
    '      </ul>',
    '      <div role="tabpanel"><code>npx playwright test</code></div>',
    '    </div>',
    '  );',
    '}',
  ].join('\n');
  const docGroups = [
    { group: 'g1', labels: ['npm', 'yarn'], items: [{ label: 'npm', active: true, panel: 'npm init playwright' }, { label: 'yarn', active: false, panel: 'yarn create playwright' }] },
    { group: 'g2', labels: ['npm', 'yarn'], items: [{ label: 'npm', active: true, panel: 'npx playwright test' }, { label: 'yarn', active: false, panel: 'yarn playwright test' }] },
  ];
  const docRes = enhanceSection(docCode, { data: [] }, { tabGroups: docGroups });
  assert.equal(docRes.client, true);
  assert.match(docRes.code, /const \[tab, setTab\] = useState\(0\)/);
  assert.match(docRes.code, /const \[tab2, setTab2\] = useState\(0\)/);
  assert.equal((docRes.code.match(/Panels: string\[\]\[\]/g) || []).length, 2);

  // 2. Mixed: 1 inline active tab + N-1 .map() inactive tabs (Resend SDK switcher)
  const mixedCode = [
    'const logos = [];',
    'export function SdkTabs() {',
    '  return (',
    '    <div>',
    '      <div role="tablist">',
    '        <button role="tab" aria-selected="true" className="text-foreground"><span>Node.js</span></button>',
    '        {logos.map((item, i) => (',
    '          <button key={i} role="tab" aria-selected="false" className="text-muted">{item.label}</button>',
    '        ))}',
    '      </div>',
    '      <div role="tabpanel"><pre>const resend = new Resend();</pre></div>',
    '    </div>',
    '  );',
    '}',
  ].join('\n');
  const mixedRes = enhanceSection(
    mixedCode,
    { data: [{ name: 'logos', fields: ['label'], rows: [{ label: 'Python' }, { label: 'Go' }] }] },
    { tabGroups: [{ group: 'g1', labels: ['Node.js', 'Python', 'Go'], items: [
      { label: 'Node.js', active: true, panel: 'const resend = new Resend();' },
      { label: 'Python', active: false, panel: 'import resend' },
      { label: 'Go', active: false, panel: 'client := resend.NewClient()' },
    ] }] }
  );
  assert.equal(mixedRes.client, true);
  assert.match(mixedRes.code, /onClick=\{\(\) => setTab\(0\)\}/);
  assert.match(mixedRes.code, /onClick=\{\(\) => setTab\(i \+ 1\)\}/);
  assert.match(mixedRes.code, /logosPanels: string\[\]\[\]/);

  // 3. Anchor tab array using `cta` field (Neon)
  const ctaCode = [
    'const tabs = [];',
    'export function AnchorTabs() {',
    '  return (',
    '    <div>',
    '      {tabs.map((item, i) => (',
    '        <a key={i} href={item.href} className={`px-2 ${item.textColorClass}`}>{item.cta}</a>',
    '      ))}',
    '    </div>',
    '  );',
    '}',
  ].join('\n');
  const ctaRes = enhanceSection(
    ctaCode,
    { data: [{ name: 'tabs', fields: ['href', 'textColorClass', 'cta'], rows: [
      { href: '#a', textColorClass: 'text-white', cta: 'Lakebase Architecture' },
      { href: '#b', textColorClass: 'text-gray', cta: 'Advanced Autoscaling' },
    ] }] },
    { tabGroups: [{ group: 'g1', labels: ['Lakebase Architecture', 'Advanced Autoscaling'], items: [
      { label: 'Lakebase Architecture', active: true },
      { label: 'Advanced Autoscaling', active: false },
    ] }] }
  );
  assert.equal(ctaRes.client, true);
  assert.match(ctaRes.code, /const \[tab, setTab\] = useState\(0\)/);
  assert.match(ctaRes.code, /setTab\(i\)/);
});

test('buildSite: promotes Header/Footer to root app/layout.tsx only when present on ALL pages (no phantom footer on /signup)', () => {
  const mkPage = (slug, url, hasFooter) => {
    const kids = [
      { i: 2, t: 'header', r: [0, 0, 1440, 64], s: {}, k: ['Brand Nav'] },
      { i: 3, t: 'section', r: [0, 64, 1440, 600], s: {}, k: ['Body ' + slug] },
    ];
    if (hasFooter) kids.push({ i: 4, t: 'footer', r: [0, 664, 1440, 200], s: {}, k: ['Copyright 2026'] });
    return {
      slug, url, finalUrl: url, status: 200,
      raw: {
        url, viewport: { w: 1440, h: 900 }, docHeight: 900, rootFontSize: 16, pageBg: '#ffffff',
        meta: { title: slug }, cssVars: {}, fontFaces: [], keyframes: {}, mediaQueries: [],
        tree: { i: 1, t: 'body', r: [0, 0, 1440, 900], s: { color: '#111111' }, k: kids },
        svgs: [], images: [], bgImages: [], media: [], interactive: [], links: [], forms: [],
      },
      probes: {},
    };
  };
  const site = buildSite({
    crawl: { origin: 'https://example.com', fonts: [], assets: { saved: [] } },
    css: [],
    pages: [
      mkPage('index', 'https://example.com/', true),
      mkPage('pricing', 'https://example.com/pricing', true),
      mkPage('signup', 'https://example.com/signup', false),
    ],
  });
  // Header is on all 3/3 pages -> promoted to globals (app/layout.tsx)
  assert.ok(site.globals.some((g) => g.type === 'header'), 'Header should be global');
  // Footer is only on 2/3 pages -> NOT promoted to root layout, so /signup never gets a phantom footer!
  assert.ok(!site.globals.some((g) => g.type === 'footer'), 'Footer must NOT leak into root layout when /signup omits it');
  const signupPage = site.pages.find((p) => p.slug === 'signup');
  assert.ok(!signupPage.blocks.some((b) => b.section.type === 'footer'));
  const pricingPage = site.pages.find((p) => p.slug === 'pricing');
  assert.ok(pricingPage.blocks.some((b) => b.section.type === 'footer'));
});
