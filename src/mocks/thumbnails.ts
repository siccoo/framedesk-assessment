import type { ContentType } from '../graphql/types';

/**
 * Deterministic generated thumbnails (SVG data URIs) so the app has no external
 * image dependency and every run looks identical.
 */
const PALETTES: Array<[string, string, string]> = [
  ['#312e81', '#6366f1', '#c7d2fe'],
  ['#134e4a', '#14b8a6', '#99f6e4'],
  ['#7c2d12', '#f97316', '#fed7aa'],
  ['#4a044e', '#c026d3', '#f5d0fe'],
  ['#1e3a8a', '#3b82f6', '#bfdbfe'],
  ['#3f2a0e', '#d97706', '#fde68a'],
  ['#14532d', '#22c55e', '#bbf7d0'],
  ['#3b0764', '#8b5cf6', '#ddd6fe'],
];

function hash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h;
}

export function thumbnailFor(id: string, type: ContentType): string {
  const h = hash(id);
  const [dark, mid, light] = PALETTES[h % PALETTES.length]!;
  const cx = 60 + (h % 200);
  const cy = 30 + ((h >> 3) % 120);
  const r = 60 + ((h >> 5) % 70);
  const stripes =
    type === 'ARTICLE'
      ? `<g fill="${light}" opacity=".55"><rect x="36" y="118" width="150" height="8" rx="4"/><rect x="36" y="134" width="110" height="8" rx="4"/></g>`
      : type === 'PODCAST'
        ? `<g fill="${light}" opacity=".6">${Array.from({ length: 18 }, (_, i) => {
            const bh = 10 + ((h >> (i % 16)) % 40);
            return `<rect x="${40 + i * 13}" y="${140 - bh}" width="6" height="${bh}" rx="3"/>`;
          }).join('')}</g>`
        : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${dark}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${light}" opacity=".18"/><circle cx="${320 - cx / 2}" cy="${180 - cy / 3}" r="${r / 2}" fill="${light}" opacity=".12"/>${stripes}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
