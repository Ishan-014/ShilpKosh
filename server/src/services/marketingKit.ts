/**
 * Marketing kit: ready-to-post images generated from a product.
 *   post   1080×1350  Instagram/Facebook feed (4:5)
 *   story  1080×1920  Instagram/WhatsApp status (9:16)
 *   poster 1240×1754  printable A-size stall poster with a big QR ("scan → verify → pay")
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { db, now, save } from '../db.js';
import { saveFile, localPathFromUrl } from '../lib/storage.js';
import { FONT, svgLines, wrap } from '../lib/web.js';
import type { Lang, Product } from '../types.js';
import { ensureCertificate, qrPng } from './certificates.js';

const CREAM = '#FFF8EF';
const TERRACOTTA = '#C2410C';
const INK = '#2B1608';
const MUTED = '#7C6A5C';
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export async function productImageBuffer(p: Product): Promise<Buffer> {
  const url = p.images[0]?.url;
  const file = url ? localPathFromUrl(url) : null;
  if (file && fs.existsSync(file)) return fs.readFileSync(file);
  return sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#F3E8DA' } }).jpeg().toBuffer();
}

const svg = (w: number, h: number, body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

function texts(p: Product, lang: Lang) {
  const vendor = db.users.find((u) => u.id === p.vendorId);
  const other: Lang = lang === 'hi' ? 'en' : 'hi';
  return {
    title: p.title[lang] || p.title[other],
    subtitle: p.title[other],
    story: p.story[lang] || p.story[other],
    artisan: vendor?.name ?? '',
    place: p.origin || vendor?.region || '',
    craft: p.craft,
    upi: vendor?.upiId ?? '',
    handmade: lang === 'hi' ? 'हस्तनिर्मित' : 'Handmade',
    verified: lang === 'hi' ? '✓ सत्यापित हस्तनिर्मित' : '✓ Verified Handmade',
    scan: lang === 'hi' ? 'स्कैन करें — कहानी देखें, असली होने की पुष्टि करें और UPI से भुगतान करें' : 'Scan to see the story, verify it is genuine and pay by UPI',
    by: lang === 'hi' ? 'कारीगर' : 'Artisan',
  };
}

/** 1080×1350 feed post. */
async function makePost(p: Product, lang: Lang, qr: Buffer): Promise<Buffer> {
  const W = 1080, H = 1350;
  const t = texts(p, lang);
  const photo = await sharp(await productImageBuffer(p)).resize(1080, 1000, { fit: 'contain', background: '#FFFFFF' }).toBuffer();
  const titleLines = wrap(t.title, 54, 760, 2);
  const overlay = svg(
    W,
    H,
    `<rect x="0" y="1000" width="${W}" height="350" fill="${CREAM}"/>
     <rect x="0" y="996" width="${W}" height="8" fill="${TERRACOTTA}"/>
     <rect x="40" y="40" rx="26" width="300" height="56" fill="${TERRACOTTA}"/>
     ${svgLines([t.verified], { x: 190, y: 78, size: 26, weight: 800, color: '#fff', anchor: 'middle' })}
     ${svgLines(titleLines, { x: 50, y: 1080, size: 54, weight: 800, color: INK, lineHeight: 64 })}
     ${svgLines([`${t.artisan} · ${t.craft}`], { x: 50, y: 1080 + titleLines.length * 64 + 10, size: 30, weight: 600, color: MUTED })}
     ${svgLines([inr(p.price)], { x: 50, y: 1300, size: 64, weight: 900, color: TERRACOTTA })}
     ${svgLines(['ShilpKosh · शिल्पकोश'], { x: 830, y: 1310, size: 22, weight: 700, color: MUTED, anchor: 'middle' })}`,
  );
  const qrSmall = await sharp(qr).resize(190, 190).toBuffer();
  return sharp({ create: { width: W, height: H, channels: 3, background: '#FFFFFF' } })
    .composite([{ input: photo, left: 0, top: 0 }, { input: overlay, left: 0, top: 0 }, { input: qrSmall, left: 735, top: 1080 }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** 1080×1920 story. */
async function makeStory(p: Product, lang: Lang, qr: Buffer): Promise<Buffer> {
  const W = 1080, H = 1920;
  const t = texts(p, lang);
  const img = await productImageBuffer(p);
  const bg = await sharp(img).resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: 0.75 }).toBuffer();
  const card = await sharp(img).resize(900, 900, { fit: 'contain', background: '#FFFFFF' }).toBuffer();
  const rounded = await sharp(card)
    .composite([{ input: svg(900, 900, `<rect width="900" height="900" rx="40" fill="#fff"/>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
  const titleLines = wrap(t.title, 64, 940, 2);
  const storyLines = wrap(t.story, 34, 940, 3);
  const y0 = 1260;
  const overlay = svg(
    W,
    H,
    `<text x="${W / 2}" y="150" font-family="${FONT}" font-size="40" font-weight="800" fill="#fff" text-anchor="middle">ShilpKosh · शिल्पकोश</text>
     <rect x="${W / 2 - 200}" y="180" rx="28" width="400" height="56" fill="${TERRACOTTA}"/>
     ${svgLines([t.verified], { x: W / 2, y: 218, size: 28, weight: 800, color: '#fff', anchor: 'middle' })}
     ${svgLines(titleLines, { x: 70, y: y0, size: 64, weight: 900, color: '#fff', lineHeight: 76 })}
     ${svgLines([`${t.artisan} · ${t.place}`], { x: 70, y: y0 + titleLines.length * 76 + 6, size: 34, weight: 600, color: '#FDE68A' })}
     ${svgLines(storyLines, { x: 70, y: y0 + titleLines.length * 76 + 70, size: 34, color: 'rgba(255,255,255,0.92)', lineHeight: 46 })}
     <rect x="70" y="1700" rx="24" width="420" height="120" fill="#fff"/>
     ${svgLines([inr(p.price)], { x: 280, y: 1783, size: 64, weight: 900, color: TERRACOTTA, anchor: 'middle' })}`,
  );
  const qrSmall = await sharp(qr).resize(220, 220).toBuffer();
  return sharp(bg)
    .composite([
      { input: rounded, left: 90, top: 250 },
      { input: overlay, left: 0, top: 0 },
      { input: qrSmall, left: 790, top: 1640 },
    ])
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** 1240×1754 printable stall poster. */
async function makePoster(p: Product, lang: Lang, qr: Buffer, certId: string): Promise<Buffer> {
  const W = 1240, H = 1754;
  const t = texts(p, lang);
  const photo = await sharp(await productImageBuffer(p)).resize(520, 520, { fit: 'contain', background: '#FFFFFF' }).toBuffer();
  const qrBig = await sharp(qr).resize(560, 560).toBuffer();
  const titleLines = wrap(t.title, 46, 560, 3);
  const scanLines = wrap(t.scan, 34, 1060, 2);
  const overlay = svg(
    W,
    H,
    `<rect width="${W}" height="250" fill="${TERRACOTTA}"/>
     <text x="${W / 2}" y="120" font-family="${FONT}" font-size="70" font-weight="900" fill="#fff" text-anchor="middle">शिल्पकोश · ShilpKosh</text>
     ${svgLines([`${t.artisan} — ${t.craft}`], { x: W / 2, y: 200, size: 42, weight: 700, color: '#FFEDD5', anchor: 'middle' })}
     <rect x="60" y="300" width="${W - 120}" height="600" rx="30" fill="#fff" stroke="#EADBC8" stroke-width="3"/>
     ${svgLines(titleLines, { x: 640, y: 400, size: 46, weight: 800, color: INK, lineHeight: 58 })}
     ${svgLines([t.place], { x: 640, y: 400 + titleLines.length * 58 + 10, size: 32, weight: 600, color: MUTED })}
     ${svgLines([inr(p.price)], { x: 640, y: 820, size: 84, weight: 900, color: TERRACOTTA })}
     <rect x="${W / 2 - 300}" y="960" width="600" height="600" rx="24" fill="#fff" stroke="${TERRACOTTA}" stroke-width="6"/>
     ${svgLines(scanLines, { x: W / 2, y: 1625, size: 34, weight: 700, color: INK, anchor: 'middle', lineHeight: 44 })}
     ${svgLines([`${t.verified} · ${certId}${t.upi ? ` · UPI: ${t.upi}` : ''}`], { x: W / 2, y: 1720, size: 26, weight: 600, color: MUTED, anchor: 'middle' })}`,
  );
  return sharp({ create: { width: W, height: H, channels: 3, background: CREAM } })
    .composite([
      { input: overlay, left: 0, top: 0 },
      { input: photo, left: 90, top: 340 },
      { input: qrBig, left: W / 2 - 280, top: 980 },
    ])
    .jpeg({ quality: 92 })
    .toBuffer();
}

export async function generateKit(p: Product, lang: Lang, base: string) {
  const cert = ensureCertificate(p);
  const qr = await qrPng(`${base}/p/${p.id}`, 700);
  const stamp = Date.now().toString(36);
  const [post, story, poster] = await Promise.all([makePost(p, lang, qr), makeStory(p, lang, qr), makePoster(p, lang, qr, cert.id)]);
  p.kit = {
    post: saveFile('images', post, 'jpg', `kit_${p.id}_post_${stamp}`),
    story: saveFile('images', story, 'jpg', `kit_${p.id}_story_${stamp}`),
    poster: saveFile('images', poster, 'jpg', `kit_${p.id}_poster_${stamp}`),
    lang,
    generatedAt: now(),
  };
  save();
  return p.kit;
}

