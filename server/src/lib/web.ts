import type { Request } from 'express';
import { config } from '../config.js';

/** Public base URL for QR codes and share links (env override, else the host the phone called). */
export function baseUrl(req: Request): string {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  return `${req.protocol}://${req.get('host')}`;
}

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Greedy word-wrap for SVG text (SVG has no auto-wrap). Width is estimated from character count,
 * which is close enough for poster layouts. Devanagari combining marks don't take width.
 */
export function wrap(text: string, fontSize: number, maxWidth: number, maxLines = 3): string[] {
  const visible = (s: string) => [...s].filter((c) => !/[ऀ-ःऺ-ॏ॑-ॗॢॣ]/.test(c)).length;
  const charW = fontSize * 0.56;
  const maxChars = Math.max(4, Math.floor(maxWidth / charW));
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (visible(next) > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

/** Renders lines as SVG <text>/<tspan>. */
export function svgLines(
  lines: string[],
  opts: { x: number; y: number; size: number; lineHeight?: number; weight?: number; color: string; anchor?: 'start' | 'middle' | 'end'; font?: string },
): string {
  const lh = opts.lineHeight ?? opts.size * 1.3;
  const font = opts.font ?? FONT;
  return `<text x="${opts.x}" y="${opts.y}" font-family="${font}" font-size="${opts.size}" font-weight="${opts.weight ?? 400}" fill="${opts.color}" text-anchor="${opts.anchor ?? 'start'}">${lines
    .map((l, i) => `<tspan x="${opts.x}" dy="${i === 0 ? 0 : lh}">${esc(l)}</tspan>`)
    .join('')}</text>`;
}

/** Fonts with Devanagari coverage on Windows / Linux / macOS. */
export const FONT = "Nirmala UI, Noto Sans Devanagari, Mangal, Kohinoor Devanagari, Segoe UI, Noto Sans, sans-serif";
