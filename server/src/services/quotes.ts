/** Custom-order and bulk (B2B / corporate gifting) quote logic. */
import { now, save } from '../db.js';
import type { Bilingual, Product, QuoteRequest } from '../types.js';
import { prettyPrice } from '../agents/pricing.js';

/** Volume discount for bulk orders; custom work carries a premium for the extra effort. */
export function suggestQuote(p: Product, r: Pick<QuoteRequest, 'type' | 'quantity'>) {
  const q = Math.max(1, r.quantity);
  let factor: number;
  let reason: Bilingual;
  if (r.type === 'custom') {
    factor = 1.25;
    reason = { en: '25% extra for custom design work', hi: 'कस्टम डिज़ाइन की अतिरिक्त मेहनत के लिए 25% ज़्यादा' };
  } else {
    const off = q >= 100 ? 0.25 : q >= 50 ? 0.18 : q >= 20 ? 0.12 : q >= 10 ? 0.08 : 0;
    factor = 1 - off;
    reason = off
      ? { en: `${Math.round(off * 100)}% bulk discount for ${q} pieces`, hi: `${q} पीस पर ${Math.round(off * 100)}% थोक छूट` }
      : { en: 'Regular price (discounts start at 10 pieces)', hi: 'सामान्य दाम (10 पीस से छूट शुरू)' };
  }
  const pricePerUnit = prettyPrice(p.price * factor);
  // Rough making time: hours per piece, artisans work ~6 productive hours/day, plus 2 days for packing/shipping.
  const hours = (p.hoursSpent ?? 4) * (r.type === 'custom' ? 1.3 : 1);
  const days = Math.max(3, Math.ceil((hours * q) / 6) + 2);
  return {
    pricePerUnit,
    total: pricePerUnit * q,
    days,
    reason,
    message: {
      en: `Thank you! I can make ${q} piece(s) for ₹${pricePerUnit} each (₹${pricePerUnit * q} total), ready in about ${days} days. ${reason.en}.`,
      hi: `धन्यवाद! मैं ${q} पीस ₹${pricePerUnit} प्रति पीस (कुल ₹${pricePerUnit * q}) में बना सकता/सकती हूँ, लगभग ${days} दिन में तैयार। ${reason.hi}।`,
    },
  };
}

export function sendQuote(r: QuoteRequest, q: { pricePerUnit: number; days: number; message: string }) {
  if (r.status === 'accepted') throw Object.assign(new Error('This request was already accepted'), { status: 409 });
  const pricePerUnit = Math.max(1, Math.round(q.pricePerUnit));
  r.quote = {
    pricePerUnit,
    total: pricePerUnit * r.quantity,
    days: Math.max(1, Math.round(q.days)),
    message: q.message.slice(0, 1000),
    quotedAt: now(),
  };
  r.status = 'quoted';
  r.updatedAt = now();
  save();
  return r;
}
