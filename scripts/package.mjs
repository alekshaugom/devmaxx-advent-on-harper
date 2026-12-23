import { villageShop } from "./day27-shop.mjs";
import { packageEncoder } from './day12-encoder-package.mjs';
import { mkdir, copyFile, cp, rm, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeWalkthrough, linkWalkthrough } from './code-walkthroughs.mjs';
import { prepareRiverRelease } from './day10-public-package.mjs';
import { calendarDays, includedDay } from '../hub/calendar.js';
const root = resolve(import.meta.dirname, '..');
export async function assembleHub({ archive = false } = {}) {
  const includeDrafts = !archive && process.env.INCLUDE_DRAFTS === '1';
  const dest = resolve(root, 'dist/advent-hub');
  const days = JSON.parse(await readFile(resolve(root, 'hub/days.json'), 'utf8'));
  if (days.length !== 31 || days.some((day, i) => day.day !== i + 1 || !['published','planned','scheduled'].includes(day.status))) throw new Error('Calendar must contain 31 ordered days with valid publication states.');
  // All four share a wallet, and links between them must work immediately.
  for (const number of [15, 19, 23, 24]) {
    const entry = days[number - 1];
    if (!includedDay(entry) || !entry.example || entry.releaseOnDeploy !== true)
      throw Error('Incomplete Santa & Co. release: missing Day ' + number);
  }
  await rm(dest, { recursive: true, force: true });
  await mkdir(dest, { recursive: true });
  for (const file of ['package.json', 'package-lock.json', 'config.yaml', 'calendar.js', 'resources.js', 'security.js', 'session-routing.js', 'busy.js', 'runtime-audit.js', 'day03-input.js', 'day04-input.js']) await copyFile(resolve(root, 'hub', file), resolve(dest, file));
  await mkdir(resolve(dest,'shared'), {recursive:true});
  await copyFile(resolve(root,'shared/session-owner.js'),resolve(dest,'shared/session-owner.js'));
  await writeFile(resolve(dest,'session-owner.js'), "export * from './shared/session-owner.js';\n");
  await copyFile(resolve(root,'examples/day-13-night-shift/lib/routing.js'),resolve(dest,'night-routing.js'));
  await copyFile(resolve(root,'examples/day-14-web-garden/lib/routing.js'),resolve(dest,'explorer-routing.js'));
  await copyFile(resolve(root, 'README.md'), resolve(dest, 'README.md'));
  await cp(resolve(root, 'hub/web'), resolve(dest, 'web'), { recursive: true });
  const included = days.filter(day => includedDay(day, includeDrafts));
  // Preview mode is fixed at assembly. Fabric archives never honor INCLUDE_DRAFTS.
  await writeFile(resolve(dest,'schedule.js'),
    `export const days = ${JSON.stringify(days)};\nexport const preview = ${includeDrafts};\n`);
  for (const day of included) {
    if (!/^day-\d{2}-[a-z0-9-]+$/.test(day.example || '')) throw new Error(`Invalid source directory for day ${day.day}`);
    const source = resolve(root, 'examples', day.example), target = resolve(dest, 'days', String(day.day));
    await mkdir(target, { recursive: true });
    // The lodge shares Day 15's wallet and stock tables. No separate schema.
    const files = day.day === 26 ? ['resources.js','README.md'] : ['schema.graphql','resources.js','README.md'];
    for (const file of files) await copyFile(resolve(source,file), resolve(target,file));
    if (day.day === 4) {
      await copyFile(resolve(source,'lib/input.js'),resolve(dest,'day04-input.js'));
    }
    if (![23,24,30].includes(day.day)) await cp(resolve(source,'lib'), resolve(target,'lib'), { recursive: true });
    await cp(resolve(source,'web'), resolve(dest,'web/day',String(day.day)), { recursive: true });
    if(day.day===4)await copyFile(resolve(source,'lib/input.js'),resolve(dest,'web/day/4/input.js'));
    if([5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,27,29,30].includes(day.day))await copyFile(resolve(root,'shared/daily-frame.css'),resolve(dest,'web/day',String(day.day),'frame.css'));
    if (day.day === 18) {
      const route = resolve(target, 'lib/routing.js');
      await writeFile(route, (await readFile(route, 'utf8')).replace('../../day-20-pulse/lib/model.js','../../20/lib/model.js'));
    }
    if(day.day===27){
      const page=resolve(dest,'web/day/27/index.html');
      await writeFile(page,villageShop(await readFile(page,'utf8'),await readFile(resolve(dest,'web/day/15/index.html'),'utf8')));
    }
    if(day.day===23){
      const page=resolve(dest,'web/day/23/index.html');
      const market=await readFile(resolve(dest,'web/day/15/index.html'),'utf8');
      const defs=market.slice(market.indexOf('<symbol id="art-house"'),market.lastIndexOf('</defs>'));
      await writeFile(page,(await readFile(page,'utf8')).replace('<!--market-art-->','<svg class="symbol-library" aria-hidden="true"><defs>'+defs+'</defs></svg>'));
    }
    if([23,24,26,27,28,29].includes(day.day)){
      const route=resolve(target,'resources.js');
      await writeFile(route,(await readFile(route,'utf8')).replaceAll('../day-15-christmas-market/', '../15/'));
    }
    if(day.day===21){
      await writeFile(resolve(dest,'web/day/21/scene.js'), 'export * from "../16/isometric.js?v=dials1";\n');
      const shared = resolve(target,'lib/shared.js');
      await writeFile(shared,(await readFile(shared,'utf8')).replace('../../day-16-workshop/web/', '../../../web/day/16/').replace('../../day-16-workshop/lib/', '../../16/lib/'));
    }
    if(day.day===27)await copyFile(resolve(source,'lib/motion.js'),resolve(dest,'web/day/27/motion.js'));
    if(day.day===22)for(const file of ['bytes.js','reasons.js','names.js'])await copyFile(resolve(source,'lib',file),resolve(dest,'web/day/22',file));
    if(day.day===19)await copyFile(resolve(source,'lib/game.js'),resolve(dest,'web/day/19/game.js'));
    if(day.day===18)await (await import('./folio-build.mjs')).buildFolio(source,dest);
    if(day.day===17)await copyFile(resolve(source,'lib/placement.js'),resolve(dest,'web/day/17/placement.js'));
    if(day.day===11)await copyFile(resolve(source,'lib/generator.js'),resolve(dest,'web/day/11/generator.js'));
    if (day.day === 12) {
      await copyFile(resolve(source,'lib/booth-routing.js'), resolve(dest,'booth-routing.js'));
      await copyFile(resolve(source,'lib/booth-prompts.js'), resolve(dest,'web/day/12/booth/prompts.js'));
      {
        const web = resolve(dest,'web/day/12');
        await mkdir(resolve(web,'premiere'), {recursive:true});
        const tabs = '<nav class="day-tabs" aria-label="Day 12 experiences"><a href="/day/12/">Video Booth<small>Record, respond, share</small></a><a href="/day/12/premiere/" aria-current="page">Premiere<small>Explore adaptive streaming</small></a></nav>';
        const original = await readFile(resolve(source,'web/index.html'),'utf8');
        const header = original.match(/<header[\s\S]*?<\/header>/)[0].replace('href="#design"', 'href="/day/12/premiere/#design"').replace('href="#capacity"', 'href="/day/12/premiere/#capacity"');
        const booth = (await readFile(resolve(source,'web/booth/index.html'),'utf8')).replace(/<header[\s\S]*?<\/header>/,header);
        const premiere = original.replace(/<header[\s\S]*?<\/header>/,header).replace('</head>', '<link rel="stylesheet" href="/day/12/day-tabs.css"><script type="module" src="/day/12/booth-wait.js"></script></head>').replace('</header>', '</header>' + tabs);
        await writeFile(resolve(web,'premiere/index.html'),premiere);
        await writeFile(resolve(web,'index.html'),booth);
        await writeFile(resolve(web,'booth/index.html'),booth);
      }
    }
    await writeWalkthrough(day.day,resolve(dest,'web/day',String(day.day)));
    await linkWalkthrough(day.day,resolve(dest,'web/day',String(day.day)));
  }
  if (included.some(day=>day.day===21)) {
    const { workshopPages }=await import('./workshop-pages.mjs');
    await workshopPages(resolve(dest,'web/day'),await readFile(resolve(dest,'web/day/16/index.html'),'utf8'));
  }
  if (!included.some(day=>day.day===21) && included.some(day=>day.day===16)) {
    const sandbox = resolve(dest,'web/day/16/index.html');
    await writeFile(sandbox,(await readFile(sandbox,'utf8')).replace(/<nav class="worknav"[^>]*>[\s\S]*?<\/nav>/,''));
    await rm(resolve(dest,'web/day/16/live'),{recursive:true,force:true});
    await rm(resolve(dest,'web/day/16/live.js'),{force:true});
  }
  if (included.some(day=>day.day===22)) {
    if (included.some(day=>day.day===21)) {
      const drive=resolve(dest,'web/day/22/index.html');
      await writeFile(drive,(await readFile(drive,'utf8')).replace('<!--scheduler-link-->','<a href="/day/21/">Scheduler ↗</a>'));
    }
    const docs = resolve(dest,'web/day/18/index.html');
    await writeFile(docs,(await readFile(docs,'utf8')).replace('<!--drive-link-->','<a data-drive-link hidden href="/day/22/">North Pole Drive</a>'));
  }
  // Instrument the assembled site only when Pulse itself ships.
  const pulse = included.some(day => day.day === 20);
  const folioEvents = pulse && included.some(day=>day.day===18) &&
    /export\s+(?:async\s+)?function\s+observeFolio|export\s+const\s+observeFolio/.test(await readFile(resolve(dest,'days/20/lib/collector.js'),'utf8'));
  await writeFile(resolve(dest,'observer.js'), pulse
    ? "import { observe } from './days/20/lib/collector.js';\nexport { observe };\n"
      + (folioEvents
        ? "import { observeFolio } from './days/20/lib/collector.js';\nimport { FolioLive } from './days/18/resources.js';\nFolioLive.onAction = observeFolio;\n" : "")
    : "export const observe = undefined;\n");
  if (pulse) {
    const { readdir } = await import('node:fs/promises');
    const pages = resolve(dest, 'web/day');
    // Pulse can filter traffic for scheduled direct links before their tiles unlock.
    const direct = included.filter(d=>d.status==='scheduled' && d.directAccess===true).map(d=>d.day);
    const dashboard = resolve(pages,'20/index.html');
    await writeFile(dashboard,(await readFile(dashboard,'utf8')).replace('<html ', '<html data-direct-days="'+direct.join(',')+'" '));
    for (const file of await readdir(pages, {recursive:true})) {
      if (!file.endsWith('index.html') || file.startsWith('20/')) continue;
      const page = resolve(pages, file);
      await writeFile(page, (await readFile(page, 'utf8')).replace(/<\/head>/i, '<script defer src="/day/20/presence.js"></script></head>'));
    }
  }
  if (archive && days.some(day => day.day === 10 && day.status === 'published')) await prepareRiverRelease(dest);
  // West recovery compares this build-time snapshot with Central. HTTP always uses the runtime calendar.
  if (archive && process.env.ADVENT_WEST_ONLY === '1') await writeFile(resolve(dest,'web/days.json'), JSON.stringify(calendarDays(days)));
  if (archive && days.some(day => day.day === 12 && day.status === 'published')) await packageEncoder(dest);
  let exclusions = [];
  if (archive && process.env.ADVENT_REUSE_PREMIERE === '1') {
    // Only Central accepts booth writes. West forwards every booth request.
    if (process.env.ADVENT_WEST_ONLY === '1') exclusions.push('--exclude=./days/12/lib/encoder');
    const { reusePremiere } = await import('./day12-reuse-media.mjs');
    await reusePremiere(dest);
    if (included.some(day => day.day === 10)) {
      const { riverArchiveExclusions } = await import('./day10-reuse-data.mjs');
      exclusions.push(...await riverArchiveExclusions(dest));
    }
  }
  if (archive) execFileSync('tar', [...exclusions, '-czf', resolve(root,'dist/advent-hub.tar.gz'), '-C', dest, '.']);
  return dest;
}
if (process.argv[1] === resolve(import.meta.dirname,'package.mjs')) {
  console.log('Fabric application directory: ' + await assembleHub({archive:true}));
  console.log('Archive: dist/advent-hub.tar.gz — one application for the entire series.');
}
