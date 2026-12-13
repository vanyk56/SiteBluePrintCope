// Run with SB_NEXT_MODULES as for npm run bench. Exercises the compiled app, not just extraction.
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { launchBrowser } from '../src/browser.mjs';
import { startNext } from '../src/verify/server.mjs';

const doc = `<!doctype html><html><head><title>Core test</title><style>
:root{--ifm-card:#ffffff;--ink:#111111}html[data-theme=dark]{--ifm-card:#123456;--ink:#eeeeee}
body{background:var(--ifm-card);color:var(--ink);font:16px sans-serif}
header{height:80px}button{padding:10px}img{width:80px}section{padding:20px}
.sticky{position:sticky;top:10px;will-change:transform}footer{height:2700px}
</style></head><body>
<header><nav><button id="products" aria-haspopup="menu">Products</button>
<button aria-label="Toggle theme" onclick="document.documentElement.dataset.theme='dark'">Toggle theme</button></nav></header>
<main><section><h1>Test a portal and rich panels</h1>
<div role="tablist"><button role="tab" aria-selected="true" aria-controls="panel">Alpha</button><button role="tab" aria-selected="false" aria-controls="panel">Beta</button></div>
<div role="tabpanel" id="panel"><img src="/a.jpg" alt="Alpha image"><article>Alpha card</article></div>
</section><section><h2>Preview</h2><iframe title="Test frame" src="/frame" width="300" height="140"></iframe>
<video src="/loop.webm" width="128" height="72" autoplay muted loop></video>
</section><div class="sticky">Sticky sample</div><footer>End</footer></main>
<script>
document.querySelector('#products').onclick = () => {
  const panel = document.createElement('div'); panel.setAttribute('role','menu'); panel.style='position:fixed;top:60px;background:white';
  panel.innerHTML='<a href="/first">First option</a><a href="/second">Second option</a>'; document.body.append(panel);
  document.onkeydown = e => {if(e.key==='Escape') panel.remove()};
};
document.querySelectorAll('[role=tab]')[1].onclick = () => {
  document.querySelector('#panel').innerHTML = '<img src="/b.jpg" alt="Beta image"><table><tbody><tr><td>Beta cell</td></tr></tbody></table>';
};
onscroll = () => document.querySelector('.sticky').style.transform='scale('+(1-scrollY/10000)+')';
</script></body></html>`;
const server = http.createServer(async (req,res) => {
  const img = req.url === '/a.jpg' ? 1 : req.url === '/b.jpg' ? 2 : 0;
  if (img || req.url === '/loop.webm') {
    res.setHeader('content-type', img ? 'image/jpeg' : 'video/webm');
    return res.end(await fs.readFile(new URL(img ? './bench/_img/avatar'+img+'.jpg' : './fixture/img/loop.webm', import.meta.url)));
  }
  res.setHeader('content-type','text/html');
  res.end(req.url === '/' ? doc : '<body style="background:tomato">Frame test</body>');
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
const out = await fs.mkdtemp(path.join(os.tmpdir(),'core-e2e-'));
let app, browser;
try {
  const url = 'http://127.0.0.1:' + server.address().port;
  const child = spawn(process.execPath,['bin/site-blueprint.mjs',url,'--out',out,'--max-pages','1','--no-mobile','--no-llm','--no-snapshot','--no-zip','--no-visual','--verbose'], {stdio:'inherit'});
  assert.equal(await new Promise(r => child.on('close',r)),0);
  const root = path.join(out,(await fs.readdir(out)).find(n => n.startsWith('127.')));
  const rec = JSON.parse(await fs.readFile(path.join(root,'data/pages/index.json')));
  assert.ok(rec.probes.theme?.trigger);
  assert.equal(rec.probes.dropdowns[0]?.links.length,2);
  assert.equal(rec.probes.tabGroups[0]?.items[1]?.panelImages[0].local.startsWith('/images/'),true);
  assert.ok(rec.raw.media.find(m => m.type === 'video' && m.local?.startsWith('/media/') && m.snapshot));
  assert.ok(rec.raw.media.find(m => m.type === 'iframe' && m.snapshot));
  assert.match(JSON.stringify(rec.raw.tree),/"motion":/);
  app = await startNext(path.join(root,'project'));
  browser = await launchBrowser({});
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(app.url,{waitUntil:'networkidle'});
  await page.getByText('Products',{exact:true}).hover();
  await page.getByText('First option',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('First option',{exact:true}).waitFor({state:'hidden'});
  await page.getByText('Beta',{exact:true}).click();
  await page.getByText('Beta cell',{exact:true}).waitFor();
  assert.ok(await page.locator('img[alt="Beta image"]').evaluate(async im => { await im.decode(); return im.naturalWidth > 0; }));
  await page.getByText('Alpha',{exact:true}).click();
  await page.getByText('Alpha card',{exact:true}).waitFor();
  await page.getByText('Toggle theme',{exact:true}).click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor),'rgb(18, 52, 86)');
  assert.equal(await page.locator('img[alt="Test frame"]').count(),1);
  assert.match(await page.locator('video').getAttribute('poster'),/^\/images\//);
  assert.deepEqual(errors,[]);
  console.log('PASS portal, Escape, tabs, image, table, theme, iframe, poster, local loop, motion');
} finally { await browser?.close(); await app?.stop(); server.close(); }
