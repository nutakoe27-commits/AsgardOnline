import { hash } from './league-map.mjs';

// Seamless fog anchored to the map. Its texture depends on coordinates alone.
export function mistTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const a = c.getContext('2d'),
    pixels = a.createImageData(256, 256);
  const fields = [4, 8, 16, 32, 64].map((n) =>
    Array.from({ length: n * n }, (_, i) => (hash(i % n, (i / n) | 0, 79) % 256) / 255)
  );
  function sample(field, n, x, y) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    let u = x - ix,
      v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const value = (i, j) => field[(j % n) * n + (i % n)];
    return (
      (value(ix, iy) * (1 - u) + value(ix + 1, iy) * u) * (1 - v) +
      (value(ix, iy + 1) * (1 - u) + value(ix + 1, iy + 1) * u) * v
    );
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let v = 0;
      for (let i = 0; i < fields.length; i++) {
        const n = 4 << i;
        v += sample(fields[i], n, (x * n) / 256, (y * n) / 256) / 2 ** (i + 1);
      }
      const j = (y * 256 + x) * 4;
      pixels.data.set([213 + v * 22, 202 + v * 23, 176 + v * 26, 255], j);
    }
  a.putImageData(pixels, 0, 0);
  return c;
}
