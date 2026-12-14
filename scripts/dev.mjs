import { spawn, execFileSync } from 'node:child_process';
import { assembleHub } from './package.mjs';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const state = resolve(root, '.harper');
const { createServer } = await import('node:net');
for (const port of [10425, 10426]) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', () => reject(new Error(`Port ${port} is already in use; refusing to start.`)));
    probe.listen(port, () => probe.close(resolve));
  });
}
await mkdir(state, { recursive: true, mode: 0o700 });
const configFile = resolve(state, 'harper-config.yaml');
await mkdir(resolve(state, 'database'), { recursive: true });
await mkdir(resolve(state, 'log'), { recursive: true });
await mkdir(resolve(state, 'components'), { recursive: true });
let defaults = await readFile(resolve(root, 'node_modules/harper/static/defaultConfig.yaml'), 'utf8');
defaults = defaults.replace('rootPath: null', `rootPath: ${JSON.stringify(state)}`)
  .replace('  port: null\n  securePort: 9926', '  port: 10426\n  securePort: null')
  .replace('    port: null\n    securePort: 9925', '    port: 10425\n    securePort: null')
  .replace('  count: null', '  count: 2').replace('  stdStreams: false', '  stdStreams: true')
  .replace('    port: 1883', '    port: null').replace('    securePort: 8883', '    securePort: null')
  .replace('  enabled: true\nlogging:', '  enabled: false\nlogging:');
try { await writeFile(configFile, defaults, { flag: 'wx', mode: 0o600 }); }
catch (error) { if (error.code !== 'EEXIST') throw error; }
// Only this repository's explicitly enabled local booth may invoke its media tools.
{
  let config = await readFile(configFile, 'utf8');
  for (const [variable, command] of [['BOOTH_FFMPEG','ffmpeg'], ['BOOTH_FFPROBE','ffprobe']]) {
    const executable = process.env[variable] || execFileSync('which', [command], {encoding:'utf8'}).trim();
    process.env[variable] = executable;
    const entry = `    - ${JSON.stringify(executable)}`;
    if (!config.includes(entry)) config = config.replace('  allowedSpawnCommands:\n', `  allowedSpawnCommands:\n${entry}\n`);
  }
  await writeFile(configFile, config, {mode:0o600});
}
const runtimeEnv = { ...process.env, ROOTPATH: state, DEFAULTS_MODE: 'dev' };
if (!(await readdir(resolve(state, 'database'))).length) {
  console.log('Initializing the isolated local Harper database…');
  const install = spawn(process.execPath, ['--import', resolve(root, 'scripts/install-local.mjs'), resolve(root, 'node_modules/harper/dist/bin/harper.js'), 'install'], {
    cwd: root, stdio: 'inherit', env: { ...runtimeEnv, HDB_CONFIG: configFile, HDB_ADMIN_USERNAME: 'local-admin', HDB_ADMIN_PASSWORD: randomBytes(32).toString('hex'), NODE_HOSTNAME: 'advent-local' }
  });
  const code = await new Promise(resolve => install.on('exit', resolve));
  if (code !== 0) process.exit(code || 1);
}
const application = await assembleHub({ archive: process.env.DAY10_RELEASE === "1" });
execFileSync('npm', ['ci', '--omit=dev', '--ignore-scripts'], { cwd: application, stdio: 'inherit' });
console.log('Advent hub: http://localhost:10426/');
console.log('Day 1: http://localhost:10426/day/1/');
const child = spawn(resolve(root, 'node_modules/.bin/harper'), ['run', application], {
  cwd: root, stdio: 'inherit', env: runtimeEnv
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code ?? 0));
