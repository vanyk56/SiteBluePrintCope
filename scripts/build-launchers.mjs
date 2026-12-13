// Build .NET Framework launchers with Windows csc, or Mono mcs on a cross-build host.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected three numeric version components');
const dist = path.join(root, 'dist');
const windows = process.platform === 'win32';
const compiler = process.env.CSC || (windows ? ['Framework64','Framework']
  .map(dir => path.join(process.env.WINDIR || 'C:\\Windows','Microsoft.NET',dir,'v4.0.30319','csc.exe'))
  .find(file => fs.existsSync(file)) : 'mcs');
if (!compiler) throw Error('Install .NET Framework compiler or set CSC');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blueprint-cs-'));
const targets = [
  ['site-blueprint.exe','Launcher.cs',['-target:winexe','-r:System.Drawing.dll','-r:System.Windows.Forms.dll']],
  ['sb.exe','CliLauncher.cs',['-target:exe']],
  ['site-blueprint-mcp.exe','CliLauncher.cs',['-target:exe','-define:MCP']],
];
try {
  const info = path.join(tmp, 'Version.cs');
  fs.writeFileSync(info, `using System.Reflection;
[assembly: AssemblyVersion("${version}.0")]
[assembly: AssemblyFileVersion("${version}.0")]
[assembly: AssemblyInformationalVersion("${version}")]
[assembly: AssemblyProduct("site-blueprint")]
`);
  for (const [name, source, flags] of targets) {
    execFileSync(compiler, ['-nologo','-optimize+',...flags, '-out:' + path.join(tmp,name),
      info, path.join(root,'src','launcher',source)], {stdio:'inherit'});
  }
  fs.mkdirSync(dist, {recursive:true});
  for (const dir of [root,dist]) {
    for (const [name] of targets) fs.copyFileSync(path.join(tmp,name),path.join(dir,name));
    fs.copyFileSync(path.join(tmp,'sb.exe'),path.join(dir,'site-blueprint-cli.exe'));
  }
  console.log('Built site-blueprint, sb, site-blueprint-cli, site-blueprint-mcp v' + version);
} finally {
  fs.rmSync(tmp, {recursive:true,force:true});
}
