'use client';

import type { Look, Sfx } from './battlePlayer';
import { getPrefs } from './prefs';

/**
 * The battle's sounds, made here with Web Audio, so there are no files to ship or to miss. One shared
 * AudioContext, unlocked by the first tap or key, and silenced by the "Sound effects" preference.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** One oscillator "note": shape, start/end frequency, duration, volume. */
function note(
  ac: AudioContext,
  type: OscillatorType,
  f0: number,
  f1: number,
  start: number,
  dur: number,
  vol: number,
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, ac.currentTime + start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), ac.currentTime + start + dur);
  gain.gain.setValueAtTime(0.0001, ac.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(vol, ac.currentTime + start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur + 0.02);
}

/** Short filtered-noise burst for "hit" impacts. */
function noise(ac: AudioContext, dur: number, vol: number, hp = 800): void {
  const n = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = hp;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
  src.stop(ac.currentTime + dur + 0.02);
}

/** Air, water, fire, falling stone: noise through a filter that slides from one pitch to another. */
function rush(ac: AudioContext, from: number, to: number, start: number, dur: number, vol: number, q = 0.9): void {
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), data = buf.getChannelData(0), at = ac.currentTime + start;
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(), band = ac.createBiquadFilter(), gain = ac.createGain();
  src.buffer = buf; band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(from, at); band.frequency.exponentialRampToValueAtTime(to, at + dur);
  gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(vol, at + dur * 0.25); gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(band).connect(gain).connect(ac.destination);
  src.start(at); src.stop(at + dur + 0.02);
}

/** What a move sounds like on its way. From afar, light gathers for a third of a second first (stage.ts). */
function moveSound(ac: AudioContext, type: string, look: Look): void {
  const go = 0.34;
  if (['strike', 'slash', 'punch', 'bite'].includes(look)) return rush(ac, 500, look === 'slash' ? 4200 : 1800, 0.18, 0.22, 0.3);
  if (['quake', 'fall', 'erupt', 'meteor', 'explode'].includes(look)) { rush(ac, 90, 45, look === 'quake' ? 0.36 : go, 0.8, 1.2, 0.7); rush(ac, 700, 160, go, 0.5, 0.25); return; }
  if (['aura', 'shield', 'curse', 'powder', 'heal', 'hazard', 'gather'].includes(look)) { [0, 0.09, 0.18].forEach((s, i) => note(ac, 'sine', look === 'curse' ? 420 - i * 90 : 440 + i * 180, look === 'curse' ? 200 : 900 + i * 200, s, 0.3, 0.05)); return; }
  note(ac, 'triangle', 160, 620, 0, go, 0.07);
  if (look === 'bolt' || type === 'Electric') { [0, 0.075, 0.15, 0.225].forEach((s) => { rush(ac, 5200, 1800, go + s, 0.07, 0.5, 0.6); note(ac, 'sawtooth', 1500, 110, go + s, 0.06, 0.05); }); return; }
  if (['leaf', 'volley', 'blades'].includes(look)) { [0, 0.08, 0.16].forEach((s) => rush(ac, 1800, 4600, go + s, 0.13, 0.28)); return; }
  if (['rings', 'sound', 'warp', 'drain'].includes(look)) { note(ac, 'sine', 780, 240, go, 0.42, 0.09); note(ac, 'sine', 800, 262, go, 0.42, 0.06); return; }
  if (type === 'Water' || look === 'wave') return rush(ac, 1500, 420, go, 0.6, 0.4, 0.6);
  if (look === 'beam') { note(ac, 'sawtooth', 300, 130, go, 0.6, 0.06); note(ac, 'sawtooth', 453, 198, go, 0.6, 0.04); }
  rush(ac, look === 'storm' ? 500 : 260, look === 'storm' ? 1900 : 950, go, 0.62, 0.42, 0.6);
}

/** What a card sounds like when its type takes it (components/battle/summon.ts). */
function openSound(ac: AudioContext, type: string): void {
  note(ac, 'sine', 120, 44, 0, 0.5, 0.3);
  if (type === 'Electric') { [0.2, 0.26, 0.31].forEach((s) => { rush(ac, 5200, 1800, s, 0.08, 0.5, 0.6); note(ac, 'sawtooth', 1500, 110, s, 0.07, 0.05); }); return; }
  if (['Rock', 'Ground', 'Fighting', 'Dragon'].includes(type)) { rush(ac, 90, 45, 0.26, 0.7, 1.1, 0.7); rush(ac, 700, 160, 0.26, 0.4, 0.25); return; }
  if (['Ice', 'Steel', 'Fairy', 'Psychic'].includes(type)) { [0, 0.06, 0.12, 0.2].forEach((s, i) => note(ac, 'sine', 1400 + i * 420, 1380 + i * 420, 0.22 + s, 0.4, 0.05)); rush(ac, 3000, 6500, 0.26, 0.3, 0.12); return; }
  if (['Ghost', 'Dark'].includes(type)) { note(ac, 'sine', 220, 90, 0, 0.9, 0.12); note(ac, 'sine', 233, 95, 0, 0.9, 0.1); rush(ac, 900, 200, 0.1, 0.7, 0.15); return; }
  const air = ['Flying', 'Grass', 'Bug'].includes(type);
  rush(ac, type === 'Water' ? 1500 : air ? 900 : 300, type === 'Water' ? 420 : air ? 2800 : 1000, 0, 0.75, air ? 0.26 : 0.4, 0.6);
}

export function playSfx(kind: Sfx | undefined, type = 'Normal', look?: Look): void {
  if (!kind) return;
  if (getPrefs().muteSound) return;
  const ac = audio();
  if (!ac) return;
  switch (kind) {
    case 'move':
      moveSound(ac, type, look ?? 'strike');
      break;
    case 'hit':
      noise(ac, 0.16, 0.22, 700);
      note(ac, 'sawtooth', 220, 90, 0, 0.16, 0.1);
      break;
    case 'crit':
      noise(ac, 0.2, 0.28, 600);
      note(ac, 'sawtooth', 260, 70, 0, 0.2, 0.14);
      break;
    case 'super': // bright rising arpeggio
      note(ac, 'square', 660, 680, 0, 0.07, 0.12);
      note(ac, 'square', 880, 900, 0.07, 0.07, 0.12);
      note(ac, 'square', 1175, 1200, 0.14, 0.1, 0.12);
      break;
    case 'resist': // dull low blip
      note(ac, 'triangle', 300, 200, 0, 0.16, 0.1);
      break;
    case 'faint': // descending defeat tone
      note(ac, 'square', 520, 90, 0, 0.5, 0.14);
      break;
    case 'status':
      note(ac, 'triangle', 400, 300, 0, 0.12, 0.1);
      note(ac, 'triangle', 320, 240, 0.12, 0.12, 0.1);
      break;
    case 'heal':
      [523, 659, 784].forEach((f, i) => note(ac, 'sine', f, f * 1.01, i * 0.07, 0.24, 0.07));
      break;
    case 'boost':
      note(ac, 'sine', 500, 900, 0, 0.18, 0.1);
      break;
    case 'throw': // a card through the air
      rush(ac, 700, 3600, 0, 0.36, 0.16);
      break;
    case 'land': // its edge on the platform
      note(ac, 'triangle', 190, 60, 0, 0.16, 0.2);
      noise(ac, 0.05, 0.12, 1800);
      break;
    case 'open':
      openSound(ac, type);
      break;
    case 'cursor':
      note(ac, 'square', 880, 880, 0, 0.035, 0.05);
      break;
    case 'select':
      note(ac, 'square', 1047, 1047, 0, 0.05, 0.07);
      note(ac, 'square', 1568, 1568, 0.05, 0.07, 0.07);
      break;
    case 'win': // our own little fanfare
      [[523, 0], [523, 0.13], [523, 0.26], [659, 0.39], [587, 0.62], [659, 0.75], [784, 0.88]].forEach(([f, t]) => {
        note(ac, 'square', f!, f!, t!, t === 0.88 ? 0.6 : 0.12, 0.09);
        note(ac, 'triangle', f! / 2, f! / 2, t!, t === 0.88 ? 0.6 : 0.12, 0.1);
      });
      break;
  }
}
