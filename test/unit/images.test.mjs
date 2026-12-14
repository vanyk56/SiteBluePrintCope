import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { downloadImages } from '../../src/images.mjs';

test('images rejects invalid input before crawling', async () => {
  await assert.rejects(downloadImages('file:///test'), /HTTP/);
  await assert.rejects(downloadImages('https://user@example.com/'), /HTTP/);
  await assert.rejects(downloadImages('https://example.com/', {maxPages:-1}), /maxPages/);
});

test('images exports only pictures across pages, including responsive sources, without duplicates', {timeout:90000}, async t => {
  if (process.env.SB_SKIP_BROWSER === '1') return t.skip('SB_SKIP_BROWSER=1');
  const {launchBrowser} = await import('../../src/browser.mjs');
  try { const browser = await launchBrowser({}); await browser.close(); }
  catch { return t.skip('Chromium unavailable'); }
  const out = await fs.mkdtemp(path.join(os.tmpdir(),'sb-img-'));
  const requests = [];
  const server = http.createServer((req,res) => {
    const url = req.url;
    requests.push(url);
    if (url === '/robots.txt') return res.end('User-agent: *\nDisallow: /hidden');
    if (url === '/fake.png') {
      res.setHeader('content-type','text/html');
      return res.end('<html>file missing</html>');
    }
    if (url.endsWith('.svg')) {
      res.setHeader('content-type','image/svg+xml');
      return res.end('<svg xmlns="http://www.w3.org/2000/svg"><title>' +
        (url === '/alias.svg' ? '/first.svg' : url) + '</title><rect width="8" height="8"/></svg>');
    }
    if (url === '/' || url === '/second') {
      res.setHeader('content-type','text/html');
      return res.end(url === '/' ? `<style>body{background-image:url(/bg.svg)}body:before{content:url(/before.svg)}</style>
        <picture><source media="(max-width:1px)" srcset="/narrow.svg 1x, /large.svg 2x"><img src="/first.svg"></picture>
        <img loading="lazy" data-src="/lazy.svg"><video poster="/poster.svg"></video>
        <svg width="8" height="8"><circle r="2"/></svg><img src="/fake.png">
        <a href="/second">More</a><a href="/hidden">Hidden</a>` :
        '<img src="/alias.svg"><img src="/last.svg"><a href="/original.svg">Original</a>');
    }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    const r = await downloadImages(url,{out,maxPages:2,depth:1,mobile:false,sitemap:false,assetRetries:0});
    assert.equal(r.pages.length,2);
    assert.ok(!requests.includes('/hidden'));
    for (const name of ['first','narrow','large','lazy','bg','before','poster','last','original']) {
      assert.ok(r.saved.some(x=>x.url.endsWith('/'+name+'.svg')),name);
    }
    assert.ok(r.saved.some(x=>x.url.startsWith('data:image/svg+xml')));
    assert.equal(r.dedup,1);
    assert.equal(r.files,10);
    assert.ok(r.failed.some(x=>x.url.endsWith('/fake.png')));
    const files = await fs.readdir(r.directory);
    assert.equal(files.length,10);
    assert.ok(files.every(f=>f.endsWith('.svg')));
    assert.deepEqual((await fs.readdir(path.dirname(r.directory))).sort(),['images','manifest.json']);
    assert.equal(JSON.parse(await fs.readFile(r.report,'utf8')).files,10);
  } finally { server.close(); await fs.rm(out,{recursive:true,force:true}); }
});
