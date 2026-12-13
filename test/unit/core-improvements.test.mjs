import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnv, run } from '../../src/verify/build.mjs';
import { redirectTracker } from '../../src/crawl/policy.mjs';
import { pageCss, variableDiff, prepareEffects } from '../../src/output/page-effects.mjs';
import { panelJsx } from '../../src/output/panels.mjs';
import { AssetStore } from '../../src/crawl/assets.mjs';
import { createTw } from '../../src/analyze/tailwind.mjs';
import { CssVarRegistry } from '../../src/analyze/cssvars.mjs';

test('route styles include changes, additions and removals, never source markup or unrelated variables', () => {
  const home = {raw:{cssVars:{'--ifm-card':{v:'#fff'},'--keep':{v:'gray'},'--gone':{v:'10px'}}}};
  const p = {raw:{cssVars:{'--ifm-card':{v:'#111'},'--keep':{v:'gray'},'--accent':{v:'rgb(1 2 3)'}}}};
  assert.equal(pageCss({home},home),'');
  assert.equal(pageCss({home},p),':root:root{--ifm-card:#111;--accent:rgb(1 2 3);--gone:initial;}');
  assert.equal(variableDiff({'--evil':{v:'</style>'},'--evil2':{v:'red;}body{display:none'},'--url':{v:'url(//test)'}}),'');
});
test('redirect scope needs same brand and a seed or two distinct source paths', () => {
  const check = redirectTracker('https://neon.tech');
  assert.equal(check('https://neon.tech','https://neon.com.evil.test',true),false);
  assert.equal(check('https://neon.tech','https://other.com',true),false);
  assert.equal(check('https://neon.tech/a','https://neon.com/a',false),false);
  assert.equal(check('https://neon.tech/a?b','https://neon.com/a',false),false);
  assert.equal(check('https://neon.tech/b','https://neon.com/b',false),true);
  assert.equal(check('https://neon.tech','https://www.neon.com',true),true);
});
test('thread limits respect smaller settings, apply to child and do not alter parent priority',async () => {
  const env = buildEnv(9,{RAYON_NUM_THREADS:'1',TOKIO_WORKER_THREADS:'99'});
  assert.equal(env.RAYON_NUM_THREADS,'1');
  assert.equal(env.TOKIO_WORKER_THREADS,'4');
  assert.equal(buildEnv(1,{}).TOKIO_WORKER_THREADS,'1');
  const r = await run(process.execPath,['-e',"console.log(process.env.TOKIO_WORKER_THREADS,require('node:os').getPriority())"],{env,lowPriority:true});
  assert.equal(r.code,0);
  assert.match(r.output,/^4 \d+/);
});
test('cached video above 5 MiB is rejected before writing to public', async () => {
  const store = new AssetStore('.', {assets:true});
  store.offer('https://example.org/a.webm', Buffer.alloc(5242881),'video/webm');
  assert.equal(await store.save('https://example.org/a.webm','media'),null);
  assert.equal(store.failed.get('https://example.org/a.webm'),'too large');
  assert.equal(store.limit('images'),15 * 1048576);
  assert.equal(store.limit('media','audio'),15 * 1048576);
});
test('rich panel rendering escapes text and excludes inline scripts and event handlers', () => {
  const jsx = panelJsx({panelDom:{tag:'article',children:[{tag:'img',image:0,onerror:'attack'},{tag:'script',children:['{alert(1)}']}]},
    panelImages:[{src:'https://example.org/i',local:'/images/p.png'}]},()=>({}));
  assert.match(jsx,/\/images\/p.png/);
  assert.doesNotMatch(jsx,/<script|onerror/);
  assert.match(jsx,/\{"\{alert\(1\)\}"\}/);
});
test('view timeline is progressive and respects reduced motion', () => {
  const p = {rec:{},raw:{tree:{i:0,motion:{points:[0,50,100].map(at => ({at,opacity:String(at/100),transform:'none'}))}}}};
  prepareEffects(p);
  assert.match(p.effectCss,/animation-timeline:view\(\)/);
  assert.match(p.effectCss,/prefers-reduced-motion:no-preference/);
  assert.match(p.raw.tree.effectClass,/sb-motion/);
});
test('variable axes, subgrid and long clip paths survive class generation', () => {
  const vars = new CssVarRegistry();
  const tw = createTw({fontMap:{},colors:[]},{vars});
  const axes = tw.INH.fontAxes({'font-variation-settings':'"wght" 452, "opsz" 15','font-optical-sizing':'none'});
  assert.match(axes,/font-variation-settings/);
  assert.match(axes,/opsz/);
  const g = tw.groups({t:'div',r:[0,0,100,100],s:{'grid-template-columns':'subgrid','grid-template-rows':'subgrid',
    'backdrop-filter':'blur(8px)','mix-blend-mode':'multiply','clip-path':'polygon('+'10% 12%,'.repeat(28)+'0 0)'}},{},{},null);
  assert.equal(g.gridCols,'grid-cols-subgrid');
  assert.equal(g.gridRows,'grid-rows-subgrid');
  assert.match(g.clip,/var\(--sb-clip-/);
  assert.equal(g.blend,'mix-blend-multiply');
  assert.equal(g.backdrop,'backdrop-blur-[8px]');
});
