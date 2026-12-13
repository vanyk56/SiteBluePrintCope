// Rebuild a trusted capture in a fresh directory, without modifying either the capture or the generator.
import path from 'node:path';
import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const [capture, destination, repo = '.'] = process.argv.slice(2);
if (!capture || !destination) throw Error('Usage: node test/replay.mjs CAPTURE NEW_DIRECTORY [PATH_TO_GENERATOR]');
const load = file => import(pathToFileURL(path.resolve(repo, 'src', file)).href);
const {buildSite,loadCrawl} = await load('analyze/site.mjs');
const {writeProject} = await load('output/project.mjs');
const {nextBuild} = await load('verify/build.mjs');
const {startNext} = await load('verify/server.mjs');
const {visualRegression} = await load('verify/visual.mjs');
const outDir = path.resolve(destination);
await fs.mkdir(outDir);
for (const part of ['data','screenshots','project/public']) {
  await fs.cp(path.resolve(capture,part), path.join(outDir,part), {recursive:true});
}
const site = buildSite(await loadCrawl(outDir));
await writeProject(site,outDir);
const project = path.join(outDir,'project');
const build = await nextBuild(project);
if (build.code !== 0) throw Error(build.output.slice(-1500));
const server = await startNext(project);
try {
  const visual = await visualRegression({site,outDir,baseUrl:server.url});
  console.log(visual.average,visual.layout);
  await fs.writeFile(path.join(outDir,'verify/selfcheck.json'),JSON.stringify({visual,build:{ok:true,ms:build.ms}}));
} finally { await server.stop(); }
