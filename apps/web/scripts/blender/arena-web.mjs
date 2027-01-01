// node arena-web.mjs, from the folder with arena-grade.py's PNGs: takes the back wall out of the rendered rooms (a floor in
// the dark, like the landing's first picture) and writes public/art/fight*.avif and arena*.avif
import { statSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
const ART = fileURLToPath(new URL('../../public/art/', import.meta.url)), E = [0, .05, .1, .15, .2, .25, .3, .35, .4, .45, .5, .55, .6, .65, .7, .75, .8, .85, .9, .95, 1], ease = (x) => x * x * (3 - 2 * x);
const JOBS = { fight: { keys: ['', '-a', '-b', '-pot'], out: [['', 1920]] }, 'fight-tall': { keys: ['', '-a', '-b', '-pot'], out: [['', 1040]] }, arena: { keys: ['', '-left', '-right'], out: [['-1200', 1200], ['-2000', 2000]] }, 'arena-tall': { keys: ['', '-left', '-right'], out: [['-780', 780]] } };
await Promise.all(Object.entries(JOBS).map(async ([n, j]) => {
  const { data, info } = await sharp(`${n}.png`).greyscale().raw().toBuffer({ resolveWithObject: true }), { width: w, height: h, channels: c } = info;
  const row = (y) => { let s = 0; for (let x = 0; x < w * .4; x += 3) s += data[(y * w + x) * c]; return s; };
  let seam = 0, best = 0; for (let y = Math.round(h * .12); y < h * .6; y++) { const d = row(y - 2) - row(y + 2); if (d > best) { best = d; seam = y; } }
  // no back wall at all: the floor comes out of the dark a little way in front of it
  const dn = h * .2, stop = (y, a) => `<stop offset="${(y / h).toFixed(4)}" stop-color="#000" stop-opacity="${a.toFixed(4)}"/>`;
  const veil = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="${h}" gradientUnits="userSpaceOnUse">${E.map((x) => stop(seam + 3 + dn * x, 1 - ease(x))).join('')}</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`);
  await Promise.all(j.keys.map(async (k) => { const soft = await sharp(`${n}${k}.png`).composite([{ input: veil }]).png().toBuffer();
    for (const [sfx, W] of j.out) { const f = `${n}${k}${sfx}.avif`; await sharp(soft).resize(W).avif({ quality: n.startsWith('fight') && k ? 66 : 58, effort: 5 }).toFile(ART + f); console.log(f, Math.round(statSync(ART + f).size / 1024) + ' KB', 'edge at', (seam / h).toFixed(3)); } }));
}));
// the platform alone (stand.png and ring.png, 1400x700): the floor round it runs out into nothing before the picture ends,
// and the ring is a mask, for a page to fill with any colour
const oval = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="700"><defs><radialGradient id="g">${E.map((x) => `<stop offset="${(.74 + .26 * x).toFixed(3)}" stop-opacity="${ease(x).toFixed(4)}"/>`).join('')}</radialGradient></defs><rect width="1400" height="700" fill="url(#g)"/></svg>`);
const save = (im, f) => im.avif({ quality: 60, effort: 5 }).toFile(ART + f).then(() => console.log(f, statSync(ART + f).size));
await save(sharp('stand.png').ensureAlpha().composite([{ input: oval, blend: 'dest-out' }]), 'stand.avif');
await save(sharp({ create: { width: 1400, height: 700, channels: 3, background: '#fff' } }).joinChannel(await sharp('ring.png').extractChannel(0).toBuffer()), 'stand-ring.avif');
