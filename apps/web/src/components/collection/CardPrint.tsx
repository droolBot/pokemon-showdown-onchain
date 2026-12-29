'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Tone } from '@/lib/cardLook';

/**
 * The card's own artwork, printed behind its fighter as two plates of dots mixed from the card's
 * colour. Choose another card and the dots run back into the card, then the new card's run out.
 * It draws only while they move. No WebGL2, or a scan the page may not read: the room stays plain.
 *
 * The shape of the dots (dot() and its table) comes from GLSL Studies by Gökay Aydoğan,
 * print/lib/05_offset_halftone_rosette.glsl, https://github.com/gokayfem/glsl-studies
 *
 * MIT License. Copyright (c) 2026 Gökay Aydoğan
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
 * associated documentation files (the "Software"), to deal in the Software without restriction,
 * including without limitation the rights to use, copy, modify, merge, publish, distribute,
 * sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions: The above copyright notice and this
 * permission notice shall be included in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
 * NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
 * OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D card; uniform vec2 res; uniform float cell, spread; uniform vec3 dark, light;
out vec4 o;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// how bright the card's picture is around q (0 to 1 across the print); the picture covers the print
float tone(vec2 q) {
  const vec2 at = vec2(.07, .105), size = vec2(.86, .375); // the art window of a card
  float want = res.x / res.y, have = size.x * .716 / size.y;
  q = (q - .5) * (want < have ? vec2(want / have, 1.) : vec2(1., have / want)) + .5;
  return dot(textureLod(card, at + q * size, log2(max(1., cell * 620. / res.x))).rgb, vec3(.3, .55, .15));
}
// dots end before the page's text, and grow outwards from the card as spread goes from 0 to 1
float room(vec2 q) {
  return smoothstep(0., .36, q.x) * (1. - smoothstep(.6, .98, q.x)) * (1. - smoothstep(.76, 1., q.y))
    * clamp((spread * 1.7 - q.x) / .7, 0., 1.);
}
float dot_(vec2 d, float cover) {
  float v = cos(6.2831853 * d.x) + cos(6.2831853 * d.y);
  const float cut[9] = float[9](2., 1.627, 1.289, .994, .733, .505, .305, .133, 0.);
  float a = clamp(min(cover, 1. - cover) * 16., 0., 7.9999); int i = int(a);
  float lim = mix(cut[i], cut[i + 1], fract(a)) * sign(.5 - cover);
  float aa = clamp(3.55 / cell * length(sin(6.2831853 * d)), .034, 1.35);
  return smoothstep(-aa, aa, v - lim) * smoothstep(.00025, .012, cover);
}
float plate(vec2 p, float angle, float from, float to, float most) {
  mat2 r = rot(angle); vec2 s = r * p / cell, id = floor(s + .5), q = transpose(r) * (id * cell) / res;
  return dot_(s - id, smoothstep(from, to, tone(q)) * most * room(q));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  o = mix(vec4(0.), vec4(dark, 1.), plate(p, .2618, .1, .8, .86));
  o = mix(o, vec4(light, 1.), plate(p, 1.309, .45, 1., .62));
}`;

/** Any CSS colour as the three numbers a shader wants. */
function rgb(color: string): number[] {
  const c = document.createElement('canvas').getContext('2d')!;
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255);
}

export function CardPrint({ src, tone: [hue, strength] }: { src: string | null; tone: Tone }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const print = useRef<((src: string | null, dark: string, light: string) => void) | null>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const el = canvas.current;
    // ponytail: phones don't get the print, decided once per visit (collection.css hides it there too)
    const gl = el && window.matchMedia('(min-width: 900px)').matches ? el.getContext('webgl2') : null;
    if (!el || !gl) return;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    let out = 0, goal = 0, frame = 0, last = 0, turn = 0, gone = () => {};
    const draw = () => {
      gl.uniform1f(at('spread'), 1 - (1 - out) ** 3);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const step = (now: number) => {
      const moved = (now - (last || now - 16)) / (still ? 1 : goal ? 1100 : 260);
      last = now;
      out = goal ? Math.min(1, out + moved) : Math.max(0, out - moved);
      draw();
      if (!out) gone();
      frame = out === goal ? 0 : requestAnimationFrame(step);
    };
    const run = (to: number) => {
      goal = to;
      last = 0;
      if (!frame) frame = requestAnimationFrame(step);
    };
    print.current = async (from, dark, light) => {
      const mine = ++turn;
      const cleared = new Promise<void>((r) => { gone = r; });
      run(0);
      if (!from) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = from;
      try {
        await Promise.all([img.decode(), cleared]);
        if (mine !== turn) return; // another card was chosen meanwhile
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform3fv(at('dark'), rgb(dark));
        gl.uniform3fv(at('light'), rgb(light));
        run(1);
      } catch { /* the scan can't be read: no dots for this card */ }
    };

    const size = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      el.width = el.clientWidth * dpr;
      el.height = el.clientHeight * dpr;
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(at('res'), el.width, el.height);
      gl.uniform1f(at('cell'), 11 * dpr);
      draw();
    });
    size.observe(el);
    return () => {
      turn = -1;
      print.current = null;
      size.disconnect();
      cancelAnimationFrame(frame);
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    };
  }, [still]);

  useEffect(() => {
    print.current?.(src, `oklch(0.325 ${0.108 * strength} ${hue})`, `oklch(0.47 ${0.145 * strength} ${hue})`);
  }, [src, hue, strength, still]);

  return <canvas ref={canvas} className="cs-print" aria-hidden />;
}
