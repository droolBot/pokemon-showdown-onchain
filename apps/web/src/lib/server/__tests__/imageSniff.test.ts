import { describe, expect, it } from 'vitest';
import { sniffRasterImage } from '../imageSniff';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe('sniffRasterImage', () => {
  it('recognises the raster formats card art comes in', () => {
    expect(sniffRasterImage(bytes([0x89], 'PNG', [13, 10, 26, 10]))).toBe('image/png');
    expect(sniffRasterImage(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffRasterImage(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffRasterImage(bytes('RIFF', [0, 0, 0, 0], 'WEBP'))).toBe('image/webp');
    expect(sniffRasterImage(bytes([0, 0, 0, 0x1c], 'ftypavif'))).toBe('image/avif');
  });

  it('refuses SVG/HTML even when the upstream claims image/*', () => {
    expect(sniffRasterImage(bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>'))).toBeNull();
    expect(sniffRasterImage(bytes('<?xml version="1.0"?><svg>'))).toBeNull();
    expect(sniffRasterImage(bytes('<html><body>'))).toBeNull();
    expect(sniffRasterImage(bytes([0, 0, 0, 0x18], 'ftypheic'))).toBeNull(); // HEIC: not card art
    expect(sniffRasterImage(new Uint8Array())).toBeNull();
  });
});
