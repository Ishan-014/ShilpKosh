/**
 * Listing Agent: photo + the artisan's spoken words → a complete, bilingual, sellable listing.
 */
import { config, hasOpenAI } from '../config.js';
import { S, structured, type InputContent } from '../lib/openai.js';
import { CATEGORIES, type Bilingual, type Category, type User } from '../types.js';
import { fairPrice, prettyPrice } from './pricing.js';

export interface ListingDraft {
  title: Bilingual;
  description: Bilingual;
  story: Bilingual;
  category: Category;
  craft: string;
  tags: string[];
  materials: string[];
  origin: string;
  price: number;
  materialsCost?: number;
  hoursSpent?: number;
  priceReasoning: Bilingual;
  captions: { instagram: string; whatsapp: string };
  photoTips: Bilingual | null;
}

interface ModelListing {
  title: Bilingual;
  description: Bilingual;
  story: Bilingual;
  category: Category;
  craft: string;
  tags: string[];
  materials: string[];
  origin: string;
  stated_price: number | null;
  materials_cost: number | null;
  hours_spent: number | null;
  market_price_min: number;
  market_price_max: number;
  market_reasoning: Bilingual;
  captions: { instagram: string; whatsapp: string };
  photo_tips: Bilingual | null;
}

const schema = S.obj({
  title: S.bilingual('Short, attractive product title, max 60 chars, no emojis'),
  description: S.bilingual('2-3 sentence buyer-facing description: what it is, size/use if known, care'),
  story: S.bilingual(
    'Warm first-person-from-the-artisan story (3-4 sentences) about the craft tradition, region and how this piece was made',
  ),
  category: S.enum(CATEGORIES),
  craft: S.str('Name of the traditional craft/art form, e.g. "Madhubani painting", "Channapatna toys"'),
  tags: S.arr(S.str(), '5-8 lowercase English search tags'),
  materials: S.arr(S.str(), 'Materials used, English'),
  origin: S.str('Place of origin "Village/City, State" if known, else the artisan region or ""'),
  stated_price: S.nullable(S.num('Selling price in ₹ the artisan explicitly said, else null')),
  materials_cost: S.nullable(S.num('Cost of raw materials in ₹ if mentioned, else null')),
  hours_spent: S.nullable(S.num('Total hours of work if mentioned (convert days to 8h each), else null')),
  market_price_min: S.num('Typical lower retail price in ₹ for a comparable genuine handmade item in India'),
  market_price_max: S.num('Typical upper retail price in ₹'),
  market_reasoning: S.bilingual('One sentence on why this price range'),
  captions: S.obj({
    instagram: S.str('Instagram caption in Hinglish/English with 2-4 emojis and 6-10 hashtags'),
    whatsapp: S.str('Short WhatsApp catalogue message in Hindi with price and a call to action'),
  }),
  photo_tips: S.nullable(S.bilingual('One short tip to improve the photo, only if it is blurry/dark/cluttered')),
});

const INSTRUCTIONS = `You are the Listing Agent of ShilpKosh, a marketplace that helps Indian artisans sell handmade products.
You receive a product photo and what the artisan said about it (often in Hindi, sometimes noisy speech-to-text).
Write a truthful, appealing listing. Never invent facts that contradict the photo or the artisan's words;
when something is unknown, stay general rather than making up specifics (no fake awards, no fake ages).
Hindi must be natural, simple Devanagari Hindi a village artisan understands (not overly Sanskritised).
English must be polished, premium-marketplace style. Highlight that the item is handmade and the cultural heritage.`;

export async function generateListing(input: {
  imageDataUrl?: string;
  transcript?: string;
  note?: string;
  vendor?: User;
}): Promise<ListingDraft> {
  if (!hasOpenAI()) return mockListing(input.transcript || input.note || '', input.vendor);

  const vendorCtx = input.vendor
    ? `Artisan: ${input.vendor.name}; craft: ${input.vendor.craft ?? 'unknown'}; region: ${input.vendor.region ?? 'unknown'}.`
    : '';
  const content: InputContent[] = [
    {
      type: 'input_text',
      text: `${vendorCtx}\nWhat the artisan said: """${input.transcript || '(nothing said)'}"""\n${
        input.note ? `Typed note: """${input.note}"""` : ''
      }`,
    },
  ];
  if (input.imageDataUrl) content.push({ type: 'input_image', image_url: input.imageDataUrl, detail: 'auto' });

  const m = await structured<ModelListing>({
    name: 'product_listing',
    instructions: INSTRUCTIONS,
    content,
    schema,
    model: config.openai.model,
  });

  // Price: artisan's own price wins; otherwise the fair-price formula; otherwise market midpoint.
  let price: number;
  let priceReasoning: Bilingual;
  if (m.stated_price && m.stated_price > 0) {
    price = Math.round(m.stated_price);
    priceReasoning = {
      en: `You said ₹${price}. Similar handmade items sell for ₹${m.market_price_min}–${m.market_price_max}. ${m.market_reasoning.en}`,
      hi: `आपने ₹${price} बताया। ऐसे हस्तनिर्मित सामान ₹${m.market_price_min}–${m.market_price_max} में बिकते हैं। ${m.market_reasoning.hi}`,
    };
  } else if (m.materials_cost != null || m.hours_spent != null) {
    const fp = fairPrice(m.materials_cost ?? 0, m.hours_spent ?? 0);
    const floor = Math.max(fp.price, prettyPrice(m.market_price_min));
    price = fp.price < m.market_price_min ? floor : fp.price;
    priceReasoning = {
      en: `${fp.reasoning.en} Market range: ₹${m.market_price_min}–${m.market_price_max}.`,
      hi: `${fp.reasoning.hi} बाज़ार में दाम: ₹${m.market_price_min}–${m.market_price_max}।`,
    };
  } else {
    price = prettyPrice((m.market_price_min + m.market_price_max) / 2);
    priceReasoning = {
      en: `Suggested from market range ₹${m.market_price_min}–${m.market_price_max}. ${m.market_reasoning.en} Tell me your material cost and hours for a fairer price.`,
      hi: `बाज़ार दाम ₹${m.market_price_min}–${m.market_price_max} के आधार पर सुझाव। ${m.market_reasoning.hi} सामग्री का खर्च और घंटे बताएँ तो और सही दाम बताऊँगा।`,
    };
  }

  return {
    title: m.title,
    description: m.description,
    story: m.story,
    category: m.category,
    craft: m.craft,
    tags: m.tags,
    materials: m.materials,
    origin: m.origin || input.vendor?.region || '',
    price,
    materialsCost: m.materials_cost ?? undefined,
    hoursSpent: m.hours_spent ?? undefined,
    priceReasoning,
    captions: m.captions,
    photoTips: m.photo_tips,
  };
}

/** Offline/demo fallback so the flow still works without an API key. */
function mockListing(text: string, vendor?: User): ListingDraft {
  const craft = vendor?.craft || 'Handmade craft';
  const numbers = (text.match(/\d+/g) ?? []).map(Number);
  const fp = fairPrice(numbers[0] ?? 200, numbers[1] ?? 6);
  const said = text.trim() || 'हाथ से बना सुंदर उत्पाद';
  return {
    title: { en: `Handmade ${craft}`, hi: `हस्तनिर्मित ${craft}` },
    description: {
      en: `A one-of-a-kind handmade ${craft.toLowerCase()} crafted with care. ${said}`,
      hi: `प्यार और मेहनत से हाथ से बना अनोखा उत्पाद। ${said}`,
    },
    story: {
      en: `I am ${vendor?.name ?? 'an artisan'} from ${vendor?.region ?? 'India'}. This craft has been in my family for generations, and every piece is made by hand.`,
      hi: `मैं ${vendor?.name ?? 'एक कारीगर'} हूँ, ${vendor?.region ?? 'भारत'} से। यह कला हमारे परिवार में पीढ़ियों से है, और हर चीज़ हाथ से बनती है।`,
    },
    category: 'other',
    craft,
    tags: ['handmade', 'indian craft', 'artisan', 'gift'],
    materials: [],
    origin: vendor?.region ?? '',
    price: fp.price,
    materialsCost: fp.materials,
    hoursSpent: numbers[1] ?? 6,
    priceReasoning: fp.reasoning,
    captions: {
      instagram: `Handmade with love 🧡 #handmade #vocalforlocal #indianart #shilpkosh`,
      whatsapp: `नमस्ते! हमारा नया हस्तनिर्मित उत्पाद — सिर्फ़ ₹${fp.price}। ऑर्डर के लिए ShilpKosh पर देखें।`,
    },
    photoTips: null,
  };
}

/** Voice onboarding: "मेरा नाम सुनीता है, मैं मधुबनी पेंटिंग बनाती हूँ, दरभंगा से" → structured profile. */
export async function extractProfile(transcript: string): Promise<{
  name: string;
  craft: string;
  region: string;
  bio: Bilingual;
}> {
  if (!hasOpenAI()) {
    return { name: '', craft: '', region: '', bio: { en: transcript, hi: transcript } };
  }
  return structured({
    name: 'artisan_profile',
    model: config.openai.fastModel,
    instructions:
      'Extract an Indian artisan profile from their spoken self-introduction (speech-to-text, may be Hindi). ' +
      'Use "" for unknown fields. Write the name in the script it was spoken in, craft in English (e.g. "Madhubani painting"), ' +
      'region as "Town, State" in English. The bio is a 2-sentence warm first-person intro.',
    content: [{ type: 'input_text', text: transcript }],
    schema: S.obj({
      name: S.str(),
      craft: S.str(),
      region: S.str(),
      bio: S.bilingual('First-person artisan bio'),
    }),
  });
}
