// Exercise hover and menu triggers only. Do not copy page content into the result.
import { launchBrowser, newContext } from '../src/browser.mjs';
import { settle, probeDropdowns } from '../src/crawl/pageops.mjs';
import { loadRobots } from '../src/crawl/robots.mjs';
import { extractPage } from '../src/inpage/extract.mjs';
const browser = await launchBrowser({});
try {
  for (const host of ['supabase.com','vercel.com','linear.app','stripe.com']) {
    const url = 'https://' + host;
    const context = await newContext(browser, {width:1440,height:900});
    try {
      const robots = await loadRobots(context.request, url);
      if (!robots.allowed(url)) throw Error('robots.txt');
      const p = await context.newPage();
      const response = await p.goto(url, {waitUntil:'domcontentloaded',timeout:30000});
      if (!response?.ok()) throw Error('HTTP ' + response?.status());
      await settle(p);
      const raw = await p.evaluate(extractPage,{html:false,maxNodes:4000});
      const menus = await probeDropdowns(p,null,'index');
      console.log(JSON.stringify({url,status:response.status(),nodes:raw.stats.nodes,menus:menus.map(d => ({
        label:d.label, portal:!!d.portal,links:d.links.length
      }))}));
    } catch (e) { console.log(JSON.stringify({url,error:e.message.split('\n')[0]})); }
    finally { await context.close(); }
  }
} finally { await browser.close(); }
