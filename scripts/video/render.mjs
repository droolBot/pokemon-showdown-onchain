// Renders the landing's feature films from studio.html, frame by frame, over the DevTools protocol.
//   node scripts/video/render.mjs                 all six films
//   node scripts/video/render.mjs team lab        just these
//   node scripts/video/render.mjs team --stills=3,6.5,9   PNG frames + a contact sheet, for review
//   node scripts/video/render.mjs --tour [buy …]          the dashboard tour's clips (tour-scenes.js) → public/media/tour/
// Each film is a paused GSAP timeline; every frame is a seek, so the output is exact and repeatable.
// Writes a 1080p master to scripts/video/out/ (gitignored) and the 720p web cut + poster to
// apps/web/public/media/features/. Needs Chrome and ffmpeg (FFMPEG / CHROME env vars override).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const WEB = join(HERE, '../../apps/web/public/media/features');
const STEPS = join(HERE, '../../apps/web/src/components/landing/films.json'); // each film's length and captions, for the page
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const FPS = 30;
const ALL = ['pokedex', 'team', 'friends', 'launches', 'lab', 'devnet'];
const TOUR_ALL = ['faucet', 'team', 'buy', 'battle'];
const args = process.argv.slice(2);
const stills = args.find((a) => a.startsWith('--stills='))?.slice(9).split(',').map(Number);
const TOUR = args.includes('--tour'); // 16:10 cut, 960×600, no captions file
const scenes = args.filter((a) => !a.startsWith('--')).map((a) => (TOUR ? `tour-${a}` : a));
const TOUR_DIR = join(HERE, '../../apps/web/public/media/tour');
const CUT = 'crop=1728:1080:96:0,scale=960:600:flags=lanczos';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ff = (...a) => { const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' }); if (r.status) throw new Error(`ffmpeg failed: ${a.at(-1)}`); };

const port = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'film-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1920,1080',
  '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--allow-file-access-from-files',
  '--force-device-scale-factor=1', '--force-color-profile=srgb', 'about:blank',
], { stdio: 'ignore' });

let targets = [];
for (let i = 0; i < 50 && !targets.length; i++) {
  try { targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === 'page'); } catch {}
  if (!targets.length) await sleep(200);
}
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await once(ws, 'open');
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') console.error('  page error:', msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') console.error('  console:', msg.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const n = ++seq; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const frame = async (format, t) => {
  await run(`__seek(${t})`);
  const r = await send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 95 : undefined, optimizeForSpeed: true });
  return Buffer.from(r.result.data, 'base64');
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
mkdirSync(OUT, { recursive: true });
mkdirSync(WEB, { recursive: true });

mkdirSync(TOUR_DIR, { recursive: true });
for (const name of scenes.length ? scenes : TOUR ? TOUR_ALL.map((k) => `tour-${k}`) : ALL) {
  await send('Page.navigate', { url: `${pathToFileURL(join(HERE, 'studio.html'))}?s=${name}${TOUR ? '&tour=1' : ''}` });
  let ok = false;
  for (let i = 0; i < 600 && !ok; i++) { await sleep(100); ok = await run('window.__ready === true'); }
  if (!ok) throw new Error(`${name}: never got ready, still loading ${JSON.stringify(await run('[...document.images].filter((i) => !i.complete).map((i) => i.src)'))}`);
  const len = await run('__len');
  const t0 = Date.now();
  if (!TOUR) {
    const films = existsSync(STEPS) ? JSON.parse(readFileSync(STEPS, 'utf8')) : {};
    films[name] = { len, steps: await run('__caps') };
    writeFileSync(STEPS, `${JSON.stringify(Object.fromEntries(ALL.filter((k) => films[k]).map((k) => [k, films[k]])), null, 2)}
`);
  }

  if (stills) {
    const dir = join(OUT, 'stills', name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const [i, t] of stills.entries()) writeFileSync(join(dir, `${String(i).padStart(2, '0')}.png`), await frame('png', t));
    const cols = Math.min(3, stills.length), rows = Math.ceil(stills.length / cols);
    ff('-framerate', '1', '-i', join(dir, '%02d.png'), '-vf', `scale=640:360,tile=${cols}x${rows}:padding=8:color=white`, '-frames:v', '1', join(OUT, `${name}-sheet.png`));
    console.log(`${name}: ${stills.length} stills (len ${len}s) → out/stills/${name}/, out/${name}-sheet.png`);
    continue;
  }

  const master = join(OUT, `${name}.mp4`);
  const enc = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', master], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(len * FPS);
  for (let f = 0; f < n; f++) {
    if (!enc.stdin.write(await frame('jpeg', f / FPS))) await once(enc.stdin, 'drain');
    if (f % 150 === 0) process.stdout.write(`\r${name}: frame ${f}/${n}`);
  }
  enc.stdin.end();
  const [code] = await once(enc, 'close');
  if (code) throw new Error(`${name}: encoder exited ${code}`);
  if (TOUR) {
    const base = join(TOUR_DIR, name.slice(5));
    ff('-i', master, '-vf', CUT, '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${base}.mp4`);
    ff('-i', master, '-vf', CUT, '-c:v', 'libsvtav1', '-preset', '5', '-crf', '38', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${base}.av1.mp4`);
    ff('-ss', String(await run('__poster')), '-i', master, '-frames:v', '1', '-vf', CUT, '-c:v', 'libwebp', '-quality', '82', `${base}.webp`);
    console.log(`\r${name}: ${n} frames, ${len}s, rendered in ${Math.round((Date.now() - t0) / 1000)}s`);
    continue;
  }
  ff('-i', master, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(WEB, `${name}.mp4`));
  // AV1 is ~half the size at the same look; FeatureFilms offers it first (bump its V after a re-render)
  ff('-i', master, '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libsvtav1', '-preset', '5', '-crf', '44', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(WEB, `${name}.av1.mp4`));
  ff('-ss', String(await run('__poster')), '-i', master, '-frames:v', '1', '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', join(WEB, `${name}.webp`));
  console.log(`\r${name}: ${n} frames, ${len}s, rendered in ${Math.round((Date.now() - t0) / 1000)}s`);
}

ws.close();
chrome.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(0);
