// Recalculate full-frame pixelmatch for an existing run, with no media masks or vertical realignment.
import fs from 'node:fs/promises';
import path from 'node:path';
import { comparePng } from '../src/verify/visual.mjs';
for (const dir of process.argv.slice(2)) {
  const sc = JSON.parse(await fs.readFile(path.join(dir,'verify/selfcheck.json')));
  for (const row of sc.visual.pages) {
    if (!row.clone) continue;
    const [a,b] = await Promise.all([row.original,row.clone].map(f => fs.readFile(path.join(dir,f))));
    const cmp = await comparePng(a,b,{align:false,composite:false});
    console.log(JSON.stringify({name:path.basename(path.resolve(dir)),route:row.route,view:row.view,
      sections:row.similarity,strict:row.strict,layout:row.layout,masked:row.masked,unmasked:cmp.strict}));
  }
}
