// node make.mjs <version> [reserve | pick | pot]   in the folder that holds tex/ (prepare.py): draws, grades and encodes the
// landing's films into public/art/film. All three take about two and a half hours on an RTX 3050; stopped halfway, the same
// command goes on. A changed film needs a new version, here and in components/landing/Film.tsx: browsers keep the old one for a day.
// Look through every new film: once 28 frames came out with black letters while other programs were using the graphics
// card. Delete such frames and run it again.
// Needs Blender (on the PATH or in BLENDER), ffmpeg with libsvtav1 and libx264, Python with numpy, scipy and Pillow.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const HERE = `${import.meta.dirname}/`, OUT = `${HERE}../../../public/art/film/`, [v, only] = process.argv.slice(2);
if (!/^\d+$/.test(v ?? '')) throw new Error('which version?');
const run = (cmd, ...a) => execFileSync(cmd, a.map(String), { stdio: ['ignore', 'ignore', 'inherit'] });
const draw = (...a) => run(process.env.BLENDER ?? 'blender', '--background', '--python', `${HERE}films.py`, '--', ...a);
const still = async (dir, frame, name) => {
  run('python', `${HERE}grade.py`, dir, 'still', frame, 'still.png');
  await sharp('still.png').avif({ quality: 62, effort: 5, chromaSubsampling: '4:4:4' }).toFile(`${OUT}${name}.avif`);
};
const encode = (from, to, format, ...a) => run('ffmpeg', '-v', 'error', '-y', '-i', from, '-vf', `scale=out_color_matrix=bt709:out_range=tv,format=${format},setparams=color_primaries=bt709:color_trc=bt709`, '-g', 60, ...a, '-movflags', '+faststart', '-an', to);
// The fight is all sparks, and those cost the most by far: it gets a little less of everything but the dark floor, where blocks
// would show first (the variance boost), and H.264 a ceiling.
const QUALITY = { pot: [54, ['-crf', 27, '-maxrate', '3400k', '-bufsize', '6800k']], 'pot-phone': [50, ['-crf', 26, '-maxrate', '1800k', '-bufsize', '3600k']] };
const film = (dir, to, n, melt, start, first) => {
  const [av1, h264] = QUALITY[dir] ?? [36, ['-crf', 23]];
  run('python', `${HERE}grade.py`, dir, 'film', n, melt, `${dir}.mkv`, start, first);
  run('python', `${HERE}flash.py`, `${dir}.mkv`); // stops here if it flashes too much
  encode(`${dir}.mkv`, `${OUT}${to}.av1.mp4`, 'yuv420p10le', '-c:v', 'libsvtav1', '-crf', av1, '-preset', 4, '-svtav1-params', `tune=0:film-grain=4:film-grain-denoise=0${QUALITY[dir] ? ':enable-variance-boost=1:variance-boost-strength=2' : ''}`);
  encode(`${dir}.mkv`, `${OUT}${to}.mp4`, 'yuv420p', '-c:v', 'libx264', '-profile:v', 'high', ...h264, '-preset', 'slow', '-bf', 2, '-refs', 4);
};
mkdirSync(OUT, { recursive: true });

// frames, how many of the last melt into the first, the one it starts at, the still without motion, the still on phones, and
// for a film that plays on phones too: where it starts there (the words before that are the heading above it)
const FILMS = { reserve: [286, 0, 0, 240, 240], pick: [234, 0, 24, null, 220], pot: [732, 0, 0, 702, 702, 45] };
for (const [name, [n, melt, start, end, phone, from]] of Object.entries(FILMS)) {
  if (only && only !== name) continue;
  const to = `${name}-${v}`;
  draw(name, name, 1920, 960, 40, 0, n - 1);
  draw(name, `${name}-tall`, 1170, 1080, 96, phone, phone, 'tall');
  film(name, to, n, melt, start, 0);
  if (from !== undefined) {
    draw(name, `${name}-phone`, 780, 720, 40, from, n - 1, 'tall');
    film(`${name}-phone`, `${to}-tall`, n - from, 0, 0, from);
  }
  await still(name, start, to);
  if (end !== null) await still(name, end, `${to}-end`);
  await still(`${name}-tall`, phone, `${to}-tall`);
}
