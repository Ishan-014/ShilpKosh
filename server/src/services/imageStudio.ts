/**
 * "AI photo studio": turns a phone snapshot into a clean, catalogue-ready product photo.
 * 1. Fix rotation + downscale the original.
 * 2. Remove the background (provider chain).
 * 3. Trim, centre on a square studio backdrop with padding and a soft contact shadow.
 */
import sharp from 'sharp';
import { config } from '../config.js';
import { newId } from '../db.js';
import { saveFile } from '../lib/storage.js';
import type { ProductImage } from '../types.js';
import { removeBackground } from './backgroundRemoval.js';

const CANVAS = 1080;
const MAX_OBJECT = 860;

export async function normalizePhoto(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

async function composeStudio(cutoutPng: Buffer): Promise<Buffer> {
  let trimmed: Buffer;
  try {
    trimmed = await sharp(cutoutPng).trim({ threshold: 10 }).png().toBuffer();
  } catch {
    trimmed = cutoutPng; // fully transparent edge cases – keep as is
  }
  const object = await sharp(trimmed)
    .resize({ width: MAX_OBJECT, height: MAX_OBJECT, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = object.info;
  const left = Math.round((CANVAS - w) / 2);
  const top = Math.round((CANVAS - h) / 2) - 10;

  // Soft elliptical contact shadow just under the object.
  const shadowW = Math.round(w * 0.75);
  const shadowH = Math.max(18, Math.round(h * 0.06));
  const shadowSvg = Buffer.from(
    `<svg width="${CANVAS}" height="${CANVAS}" xmlns="http://www.w3.org/2000/svg">
       <ellipse cx="${CANVAS / 2}" cy="${top + h - shadowH * 0.25}" rx="${shadowW / 2}" ry="${shadowH / 2}"
                fill="rgba(60,40,20,0.28)"/>
     </svg>`,
  );
  const shadow = await sharp(shadowSvg).blur(14).png().toBuffer();

  return sharp({
    create: { width: CANVAS, height: CANVAS, channels: 3, background: config.images.studioBackground },
  })
    .composite([
      { input: shadow, left: 0, top: 0 },
      { input: object.data, left, top },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

async function framePlain(photo: Buffer): Promise<Buffer> {
  // No cut-out available: blurred-fill square so the image still looks intentional.
  const bg = await sharp(photo).resize(CANVAS, CANVAS, { fit: 'cover' }).blur(30).modulate({ brightness: 1.05 }).toBuffer();
  const fg = await sharp(photo).resize(CANVAS - 80, CANVAS - 80, { fit: 'inside' }).toBuffer();
  return sharp(bg).composite([{ input: fg, gravity: 'center' }]).jpeg({ quality: 90 }).toBuffer();
}

export async function processProductImage(input: Buffer, opts: { removeBg?: boolean } = {}): Promise<ProductImage> {
  const id = newId('img');
  const photo = await normalizePhoto(input);
  const originalUrl = saveFile('images', photo, 'jpg', `${id}_orig`);

  const cutout = opts.removeBg === false ? null : await removeBackground(photo);
  if (cutout) {
    const studio = await composeStudio(cutout.png);
    return {
      url: saveFile('images', studio, 'jpg', `${id}_studio`),
      originalUrl,
      cutoutUrl: saveFile('images', cutout.png, 'png', `${id}_cutout`),
      bgRemoved: true,
      provider: cutout.provider,
    };
  }
  return {
    url: saveFile('images', await framePlain(photo), 'jpg', `${id}_studio`),
    originalUrl,
    bgRemoved: false,
  };
}

/** Small JPEG as a data URL for vision models. */
export async function toVisionDataUrl(input: Buffer): Promise<string> {
  const small = await sharp(input).resize({ width: 1024, height: 1024, fit: 'inside' }).jpeg({ quality: 80 }).toBuffer();
  return `data:image/jpeg;base64,${small.toString('base64')}`;
}
