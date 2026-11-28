/**
 * Authenticity certificates: every published product gets a signed "Verified Handmade" record.
 * The QR on posters/tags opens a public page that re-checks the signature and the photo fingerprint.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { config } from '../config.js';
import { db, now, save } from '../db.js';
import { localPathFromUrl } from '../lib/storage.js';
import type { Certificate, Product } from '../types.js';

/** Crafts with Geographical Indication (GI) recognition in India (informational, matched by keyword). */
const GI_CRAFTS: Array<[RegExp, string]> = [
  [/madhubani|mithila/i, 'Madhubani Paintings (Bihar)'],
  [/channapatna/i, 'Channapatna Toys & Dolls (Karnataka)'],
  [/chikan/i, 'Lucknow Chikan Craft (Uttar Pradesh)'],
  [/gorakhpur.*terracotta|terracotta.*gorakhpur/i, 'Gorakhpur Terracotta (Uttar Pradesh)'],
  [/dhokra|bastar/i, 'Bastar Dhokra (Chhattisgarh)'],
  [/warli/i, 'Warli Painting (Maharashtra)'],
  [/pashmina/i, 'Kashmir Pashmina (J&K)'],
  [/banaras|banarasi/i, 'Banaras Brocades and Sarees (Uttar Pradesh)'],
  [/pochampally|ikat/i, 'Pochampally Ikat (Telangana)'],
  [/kalamkari/i, 'Kalamkari (Andhra Pradesh)'],
  [/pattachitra/i, 'Pattachitra (Odisha / West Bengal)'],
  [/blue pottery/i, 'Blue Pottery of Jaipur (Rajasthan)'],
  [/bidri/i, 'Bidriware (Karnataka)'],
  [/kondapalli/i, 'Kondapalli Toys (Andhra Pradesh)'],
  [/thanjavur|tanjore/i, 'Thanjavur Paintings (Tamil Nadu)'],
  [/phulkari/i, 'Phulkari (Punjab)'],
  [/kutch/i, 'Kutch Embroidery (Gujarat)'],
  [/sanganer/i, 'Sanganeri Hand Block Printing (Rajasthan)'],
  [/bagh print/i, 'Bagh Prints (Madhya Pradesh)'],
  [/gond/i, 'Gond Painting (Madhya Pradesh)'],
];

export function giFor(craft: string, origin: string): string | null {
  const hay = `${craft} ${origin}`;
  return GI_CRAFTS.find(([re]) => re.test(hay))?.[1] ?? null;
}

let secret: string | null = null;
function certSecret(): string {
  if (secret) return secret;
  if (config.certSecret) return (secret = config.certSecret);
  const file = path.join(config.paths.data, 'cert.secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'));
  return (secret = fs.readFileSync(file, 'utf8').trim());
}

function fingerprintOf(p: Product): string {
  const h = crypto.createHash('sha256').update(p.vendorId);
  const file = p.images[0] ? localPathFromUrl(p.images[0].originalUrl) : null;
  if (file && fs.existsSync(file)) h.update(fs.readFileSync(file));
  else h.update(p.images[0]?.originalUrl ?? 'no-image');
  return h.digest('hex');
}

const signedFields = (c: Omit<Certificate, 'signature'>) =>
  JSON.stringify([c.id, c.productId, c.vendorId, c.artisanName, c.craft, c.origin, c.materials, c.giCraft, c.fingerprint, c.issuedAt]);

const sign = (c: Omit<Certificate, 'signature'>) =>
  crypto.createHmac('sha256', certSecret()).update(signedFields(c)).digest('hex');

function newCertId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('');
  return `SK-${new Date().getFullYear()}-${rand}`;
}

/** Issues a certificate for a product if it doesn't have one yet. */
export function ensureCertificate(p: Product): Certificate {
  const existing = p.certificateId && db.certificates.find((c) => c.id === p.certificateId);
  if (existing) return existing;
  const vendor = db.users.find((u) => u.id === p.vendorId);
  const base: Omit<Certificate, 'signature'> = {
    id: newCertId(),
    productId: p.id,
    vendorId: p.vendorId,
    artisanName: vendor?.name ?? '',
    craft: p.craft,
    origin: p.origin || vendor?.region || '',
    materials: p.materials,
    giCraft: giFor(p.craft, p.origin || vendor?.region || ''),
    fingerprint: fingerprintOf(p),
    issuedAt: now(),
  };
  const cert: Certificate = { ...base, signature: sign(base) };
  db.certificates.push(cert);
  p.certificateId = cert.id;
  save();
  return cert;
}

export type Verification =
  | { ok: true; cert: Certificate; product: Product }
  | { ok: false; reason: 'not_found' | 'bad_signature' | 'photo_changed' | 'product_removed'; cert?: Certificate };

export function verifyCertificate(id: string): Verification {
  const cert = db.certificates.find((c) => c.id === id.toUpperCase());
  if (!cert) return { ok: false, reason: 'not_found' };
  const { signature, ...rest } = cert;
  const expected = sign(rest);
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return { ok: false, reason: 'bad_signature', cert };
  const product = db.products.find((p) => p.id === cert.productId);
  if (!product) return { ok: false, reason: 'product_removed', cert };
  if (fingerprintOf(product) !== cert.fingerprint) return { ok: false, reason: 'photo_changed', cert };
  return { ok: true, cert, product };
}

export function qrPng(text: string, width = 600): Promise<Buffer> {
  return QRCode.toBuffer(text, { margin: 1, width, errorCorrectionLevel: 'M', color: { dark: '#2B1608', light: '#FFFFFF' } });
}
