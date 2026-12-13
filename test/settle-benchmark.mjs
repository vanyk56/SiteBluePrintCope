// Both clocks start at DOMContentLoaded in the same page. This is not a full clone benchmark.
import { launchBrowser, newContext } from '../src/browser.mjs';
import { settle } from '../src/crawl/pageops.mjs';
import { loadRobots } from '../src/crawl/robots.mjs';
const sites = ['playwright.dev/agent-cli/introduction','ui.shadcn.com/create','stripe.com','linear.app','framer.com',
  'vercel.com','supabase.com','resend.com','neon.tech','cal.com','clerk.com','railway.com','astro.build','tailwindcss.com','webflow.com','react.dev','nextjs.org'];
const browser = await launchBrowser({});
try {
  for (const host of sites) {
    const url = 'https://' + host;
    const context = await newContext(browser, {width:1440,height:900});
    try {
      const robots = await loadRobots(context.request, new URL(url).origin);
      if (!robots.allowed(url)) throw Error('robots.txt');
      const page = await context.newPage();
      const response = await page.goto(url, {waitUntil:'domcontentloaded',timeout:30000});
      if (!response?.ok()) throw Error('HTTP ' + response?.status());
      const t = Date.now();
      const sample = async (result) => {
        const ms = Date.now() - t;
        const state = await page.evaluate(() => ({ text:document.body.innerText.length, height:document.documentElement.scrollHeight }));
        return {ms,result,...state};
      };
      const [old, current] = await Promise.all([
        page.waitForLoadState('networkidle',{timeout:8000}).then(() => sample('idle'), () => sample('timeout')),
        settle(page).then(sample)
      ]);
      console.log(JSON.stringify({url,final:page.url(),status:response.status(),title:await page.title(),old,current}));
    } catch (e) { console.log(JSON.stringify({url,error:e.message.split('\n')[0]})); }
    finally { await context.close(); }
  }
} finally { await browser.close(); }
