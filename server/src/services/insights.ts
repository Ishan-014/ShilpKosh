/**
 * Insights agent: turns marketplace data + the festival calendar into concrete, bilingual advice
 * ("Christmas in 27 days — your diya set fits; list 2 more"). Rule-based core, optional AI summary.
 */
import { config, hasOpenAI } from '../config.js';
import { FESTIVALS, inWeddingSeason } from '../data/festivals.js';
import { db } from '../db.js';
import { openai, reasoningFor } from '../lib/openai.js';
import type { Bilingual, Category, Lang, Product } from '../types.js';

const DAY = 86_400_000;
const engagement = (p: Product, orders: number) => p.views + p.likes * 5 + orders * 25;
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export interface Tip {
  kind: 'festival' | 'pricing' | 'conversion' | 'setup' | 'requests' | 'trend' | 'wedding';
  text: Bilingual;
  productId?: string;
}

export function vendorInsights(vendorId: string) {
  const today = new Date();
  const vendor = db.users.find((u) => u.id === vendorId);
  const mine = db.products.filter((p) => p.vendorId === vendorId);
  const myCats = new Set(mine.map((p) => p.category));
  const ordersBy = (pid: string) => db.orders.filter((o) => o.productId === pid && o.status !== 'cancelled').length;

  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const festivals = FESTIVALS.map((f) => ({ ...f, daysLeft: Math.round((new Date(`${f.date}T00:00:00`).getTime() - midnight) / DAY) }))
    .filter((f) => f.daysLeft >= 0 && f.daysLeft <= 90)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .map((f) => ({ ...f, matchesMe: f.categories.some((c) => myCats.has(c)) }));

  // Marketplace demand by category.
  const published = db.products.filter((p) => p.status === 'published');
  const catScore = new Map<Category, number>();
  for (const p of published) catScore.set(p.category, (catScore.get(p.category) ?? 0) + engagement(p, ordersBy(p.id)));
  const trending = [...catScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([category, score]) => ({ category, score }));

  const myProducts = mine
    .filter((p) => p.status === 'published')
    .map((p) => {
      const orders = ordersBy(p.id);
      const peers = published.filter((x) => x.category === p.category && x.vendorId !== vendorId).map((x) => x.price);
      const med = median(peers);
      return {
        id: p.id,
        title: p.title,
        views: p.views,
        likes: p.likes,
        orders,
        conversion: p.views ? orders / p.views : 0,
        price: p.price,
        categoryMedian: med || null,
        pricePosition: !med ? 'unknown' : p.price < med * 0.7 ? 'low' : p.price > med * 1.5 ? 'high' : 'fair',
      };
    })
    .sort((a, b) => b.views + b.likes * 5 - (a.views + a.likes * 5));

  const tips: Tip[] = [];
  const nextMatch = festivals.find((f) => f.matchesMe);
  if (nextMatch) {
    tips.push({
      kind: 'festival',
      text: {
        en: `${nextMatch.name.en} in ${nextMatch.daysLeft} days${nextMatch.approx ? ' (approx.)' : ''}. ${nextMatch.idea.en}`,
        hi: `${nextMatch.name.hi} में ${nextMatch.daysLeft} दिन बाकी${nextMatch.approx ? ' (लगभग)' : ''}। ${nextMatch.idea.hi}`,
      },
    });
  }
  if (inWeddingSeason(today) && (myCats.has('jewellery') || myCats.has('textile'))) {
    tips.push({ kind: 'wedding', text: { en: 'Wedding season is on — bridal and gifting sets are in demand.', hi: 'शादी का सीज़न चल रहा है — दुल्हन और उपहार सेट की माँग है।' } });
  }
  for (const p of myProducts) {
    if (p.pricePosition === 'low') {
      tips.push({
        kind: 'pricing',
        productId: p.id,
        text: {
          en: `"${p.title.en}" is priced well below similar items (₹${p.price} vs ~₹${Math.round(p.categoryMedian!)}). You may be underselling your work.`,
          hi: `"${p.title.hi}" का दाम मिलते-जुलते सामान से काफ़ी कम है (₹${p.price} बनाम ~₹${Math.round(p.categoryMedian!)})। आप अपनी मेहनत सस्ते में बेच रहे हो सकते हैं।`,
        },
      });
    }
    if (p.views >= 40 && p.orders === 0) {
      tips.push({
        kind: 'conversion',
        productId: p.id,
        text: {
          en: `"${p.title.en}" has ${p.views} views but no orders yet — add more photos from different angles or offer a small festive discount.`,
          hi: `"${p.title.hi}" को ${p.views} लोगों ने देखा पर ऑर्डर नहीं आया — अलग-अलग कोण से और फ़ोटो जोड़ें या त्योहारी छूट दें।`,
        },
      });
    }
  }
  const singlePhoto = mine.filter((p) => p.status === 'published' && p.images.length < 2).length;
  if (singlePhoto) {
    tips.push({ kind: 'conversion', text: { en: `${singlePhoto} of your products have only one photo. Buyers trust products with 3+ real photos.`, hi: `आपके ${singlePhoto} उत्पादों में सिर्फ़ एक फ़ोटो है। 3 या ज़्यादा असली फ़ोटो वाले सामान पर खरीदार ज़्यादा भरोसा करते हैं।` } });
  }
  const openReq = db.requests.filter((r) => r.vendorId === vendorId && r.status === 'open').length;
  if (openReq) {
    tips.push({ kind: 'requests', text: { en: `${openReq} custom/bulk request(s) are waiting for your quote.`, hi: `${openReq} कस्टम/थोक माँग आपके दाम का इंतज़ार कर रही हैं।` } });
  }
  const drafts = mine.filter((p) => p.status === 'draft').length;
  if (drafts) tips.push({ kind: 'setup', text: { en: `${drafts} draft(s) are not live yet — publish them.`, hi: `${drafts} ड्राफ़्ट अभी लाइव नहीं हैं — इन्हें प्रकाशित करें।` } });
  if (!vendor?.upiId) tips.push({ kind: 'setup', text: { en: 'Add your UPI ID so buyers can pay you directly.', hi: 'अपनी UPI ID जोड़ें ताकि खरीदार सीधे पैसे भेज सकें।' } });
  const top = trending[0];
  if (top && !myCats.has(top.category)) {
    tips.push({ kind: 'trend', text: { en: `Buyers are engaging most with "${top.category.replace('_', ' ')}" right now.`, hi: `अभी खरीदार "${top.category.replace('_', ' ')}" श्रेणी में सबसे ज़्यादा रुचि ले रहे हैं।` } });
  }

  return { festivals: festivals.slice(0, 5), trending, myProducts: myProducts.slice(0, 5), tips: tips.slice(0, 7) };
}

/** Short spoken-style advice in the artisan's language, based on the computed insights. */
export async function aiAdvice(vendorId: string, lang: Lang): Promise<string | null> {
  if (!hasOpenAI()) return null;
  const vendor = db.users.find((u) => u.id === vendorId);
  const data = vendorInsights(vendorId);
  const model = config.openai.fastModel;
  const res = await openai().responses.create({
    model,
    reasoning: reasoningFor(model),
    instructions:
      `You are a friendly business mentor for an Indian artisan (${vendor?.craft ?? 'craft'}, ${vendor?.region ?? 'India'}). ` +
      `Using ONLY the data given, give 3 short, concrete actions for the next 2 weeks, in ${lang === 'hi' ? 'simple Hindi (Devanagari)' : 'simple English'}. ` +
      'Numbered 1-3, one sentence each, no markdown, no emojis. Mention festival names and product names from the data. Today: ' +
      new Date().toDateString(),
    input: JSON.stringify(data),
  });
  return res.output_text?.trim() || null;
}
