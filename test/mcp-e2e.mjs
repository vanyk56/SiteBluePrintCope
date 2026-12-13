// Exercise a cleanly installed package over stdio. The output folder is temporary.
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
const root = path.resolve(process.argv[2] || '.');
const pkg = JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
const temp = await fs.mkdtemp(path.join(os.tmpdir(),'sb-mcp-'));
const server = await serve(0);
const url = 'http://127.0.0.1:' + server.address().port;
const requests = [
  ['initialize',{protocolVersion:'2024-11-05'}],
  ['tools/list',{}],
  ['tools/call',{name:'discover_pages',arguments:{url,priorityOnly:true,maxPages:25}}],
  ['tools/call',{name:'export_design',arguments:{url,outDir:temp,mobile:false}}],
];
try {
  const child = spawn(process.execPath,[path.join(root,'bin/site-blueprint.mjs'),'mcp'],
    {cwd:temp,stdio:['pipe','pipe','inherit'],timeout:120000});
  let stdout = '';
  child.stdout.setEncoding('utf8').on('data', chunk => {stdout += chunk;});
  const done = new Promise((resolve,reject) => { child.on('error',reject); child.on('close',resolve); });
  child.stdin.end(requests.map(([method,params],i) => JSON.stringify({jsonrpc:'2.0',id:i+1,method,params})).join('\n')+'\n');
  assert.equal(await done,0);
  const responses = stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(responses.map(r=>r.id), [1,2,3,4]);
  const [init,listed,found,exported] = responses.map(r=>r.result);
  assert.equal(init.serverInfo.version,pkg.version);
  assert.ok(['discover_pages','export_design'].every(name=>listed.tools.some(t=>t.name===name)));
  for (const result of [found,exported]) assert.ok(!result.isError,result.content[0].text);
  const {routes} = JSON.parse(found.content[0].text);
  assert.ok(routes.some(r => r.path === '/shop'));
  assert.ok(!routes.some(r => r.path.startsWith('/private')));
  const {designFile} = JSON.parse(exported.content[0].text);
  const design = JSON.parse(await fs.readFile(designFile,'utf8'));
  assert.ok(design.views.desktop.sections.length && design.tokens.colors.length);
  assert.equal(design.views.mobile,null);
  console.log('PASS',pkg.version,listed.tools.length,'tools,',routes.length,'routes,',design.views.desktop.sections.length,'design sections');
} finally {
  server.close();
  await fs.rm(temp,{recursive:true,force:true});
}
