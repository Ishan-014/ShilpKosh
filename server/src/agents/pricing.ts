import type { Bilingual } from '../types.js';

/** Fair hourly wage used for artisan labour (₹). Roughly a skilled-worker daily wage / 8h. */
export const FAIR_HOURLY_WAGE = Number(process.env.FAIR_HOURLY_WAGE ?? 100);
const OVERHEAD = 0.1; // tools, electricity, packaging
const MARGIN = 0.3; // profit so the craft is sustainable

/** Rounds to a "shop" price: …49 / …99 under ₹1000, …99 above. */
export function prettyPrice(n: number): number {
  if (n <= 0) return 0;
  if (n < 100) return Math.max(49, Math.ceil(n / 10) * 10 - 1);
  if (n < 1000) return Math.ceil(n / 50) * 50 - 1;
  return Math.ceil(n / 100) * 100 - 1;
}

export interface FairPrice {
  price: number;
  labour: number;
  materials: number;
  overhead: number;
  margin: number;
  reasoning: Bilingual;
}

export function fairPrice(materialsCost: number, hoursSpent: number): FairPrice {
  const materials = Math.max(0, Math.round(materialsCost));
  const labour = Math.max(0, Math.round(hoursSpent * FAIR_HOURLY_WAGE));
  const base = materials + labour;
  const overhead = Math.round(base * OVERHEAD);
  const margin = Math.round((base + overhead) * MARGIN);
  const price = prettyPrice(base + overhead + margin);
  return {
    price,
    labour,
    materials,
    overhead,
    margin,
    reasoning: {
      en: `Materials ₹${materials} + your labour ₹${labour} (${hoursSpent} h × ₹${FAIR_HOURLY_WAGE}) + overhead ₹${overhead} + 30% profit ₹${margin} → ₹${price}. Don't sell below ₹${base + overhead} or you lose money.`,
      hi: `सामग्री ₹${materials} + आपकी मेहनत ₹${labour} (${hoursSpent} घंटे × ₹${FAIR_HOURLY_WAGE}) + अन्य खर्च ₹${overhead} + 30% मुनाफ़ा ₹${margin} → ₹${price}। ₹${base + overhead} से कम में न बेचें, वरना नुकसान होगा।`,
    },
  };
}
