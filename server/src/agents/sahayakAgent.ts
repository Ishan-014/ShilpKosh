/**
 * Sahayak ("helper") — the vendor's voice agent. A tool-calling loop on the OpenAI Responses API
 * that can run the artisan's shop: products, prices, stock, orders, earnings, captions, navigation.
 */
import type OpenAI from 'openai';
import { config, hasOpenAI } from '../config.js';
import { db, now, save } from '../db.js';
import { S, openai, reasoningFor } from '../lib/openai.js';
import { orderView, vendorStats, type Period } from '../lib/market.js';
import type { Lang, OrderStatus, ProductStatus, User } from '../types.js';
import { ensureCertificate } from '../services/certificates.js';
import { fairPrice } from './pricing.js';
import { vendorInsights } from '../services/insights.js';
import { generateKit } from '../services/marketingKit.js';
import { sendQuote, suggestQuote } from '../services/quotes.js';

export type ClientAction =
  | { type: 'open_screen'; screen: 'new_listing' | 'products' | 'orders' | 'dashboard' | 'reels' | 'profile' | 'requests' | 'insights' }
  | { type: 'open_product'; productId: string }
  | { type: 'open_kit'; productId: string }
  | { type: 'share'; text: string; productId?: string };

export interface AgentStep {
  tool: string;
  label: Record<Lang, string>;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

type ToolFn = (args: any, ctx: Ctx) => unknown | Promise<unknown>;
interface Ctx {
  vendor: User;
  actions: ClientAction[];
  /** Public base URL (for QR codes in the marketing kit). */
  base: string;
  language: Lang;
}

const tool = (name: string, description: string, properties: Record<string, unknown>): OpenAI.Responses.FunctionTool => ({
  type: 'function',
  name,
  description,
  strict: true,
  parameters: S.obj(properties),
});

const PRODUCT_STATUS = ['draft', 'published', 'hidden'] as const;
const ORDER_STATUS = ['placed', 'accepted', 'shipped', 'delivered', 'cancelled'] as const;

const TOOLS: OpenAI.Responses.FunctionTool[] = [
  tool('list_my_products', "List the artisan's products with id, title, price, stock, status, views and likes.", {
    status: S.enum(['all', ...PRODUCT_STATUS]),
  }),
  tool(
    'update_product',
    'Change a product. Pass null for fields that should not change. Use status "published" to make it live, "hidden" to remove from the shop.',
    {
      product_id: S.str(),
      price: S.nullable(S.num('New price in ₹')),
      stock: S.nullable(S.int('Units available')),
      status: S.nullable(S.enum(PRODUCT_STATUS)),
      title_en: S.nullable(S.str()),
      title_hi: S.nullable(S.str()),
    },
  ),
  tool('list_orders', "List the artisan's orders.", {
    filter: S.enum(['all', 'pending', ...ORDER_STATUS]),
  }),
  tool('update_order', 'Update an order: move its status and/or confirm that payment was received.', {
    order_id: S.str(),
    status: S.nullable(S.enum(ORDER_STATUS)),
    payment_received: S.nullable(S.bool()),
  }),
  tool('sales_summary', 'Earnings, orders, views and likes for a period.', {
    period: S.enum(['today', 'week', 'month', 'all']),
  }),
  tool(
    'fair_price',
    'Calculate a fair selling price from material cost and hours of work (includes fair wage, overhead and profit).',
    { materials_cost: S.num('₹'), hours_spent: S.num('hours; 1 day = 8 hours') },
  ),
  tool(
    'share_text',
    'Open the phone share sheet with a ready-made message/caption (WhatsApp, Instagram...). Write the full text yourself.',
    { text: S.str(), product_id: S.nullable(S.str()) },
  ),
  tool('open_screen', 'Navigate the app. Use new_listing when the artisan wants to add/upload a new product.', {
    screen: S.enum(['new_listing', 'products', 'orders', 'dashboard', 'reels', 'profile', 'requests', 'insights']),
    product_id: S.nullable(S.str('Open this product instead of a screen')),
  }),
  tool(
    'get_insights',
    'Business advice: upcoming festivals that fit their crafts, what buyers are engaging with, pricing vs similar products, products with views but no orders, pending requests.',
    {},
  ),
  tool('list_requests', 'List custom-order and bulk (B2B / corporate gifting) quote requests from buyers.', {
    filter: S.enum(['all', 'open', 'quoted', 'accepted', 'declined']),
  }),
  tool(
    'send_quote',
    'Send a price quote for a custom/bulk request. Pass null price/days to use the suggested quote (bulk discount or custom premium).',
    {
      request_id: S.str(),
      price_per_unit: S.nullable(S.num('Rupees per piece')),
      days: S.nullable(S.int('days to make and ship')),
      message: S.nullable(S.str('Short note to the buyer; null = default message')),
    },
  ),
  tool(
    'make_marketing_kit',
    'Create ready-to-share images for a published product: Instagram post, WhatsApp/Instagram story and a printable stall poster with QR code. Opens the kit screen.',
    { product_id: S.str() },
  ),
  tool('update_profile', "Update the artisan's profile. Pass null for unchanged fields.", {
    upi_id: S.nullable(S.str('UPI ID like name@okaxis')),
    craft: S.nullable(S.str()),
    region: S.nullable(S.str()),
  }),
];

const label = (en: string, hi: string) => ({ en, hi });

const HANDLERS: Record<string, { run: ToolFn; label: (a: any) => Record<Lang, string> }> = {
  list_my_products: {
    label: () => label('Checked your products', 'आपके उत्पाद देखे'),
    run: ({ status }, { vendor }) =>
      db.products
        .filter((p) => p.vendorId === vendor.id && (status === 'all' || p.status === status))
        .map((p) => ({
          id: p.id,
          title_en: p.title.en,
          title_hi: p.title.hi,
          price: p.price,
          stock: p.stock,
          status: p.status,
          views: p.views,
          likes: p.likes,
        })),
  },
  update_product: {
    label: (a) => label(`Updated product${a.price ? ` price → ₹${a.price}` : ''}`, `उत्पाद बदला${a.price ? ` दाम → ₹${a.price}` : ''}`),
    run: (a, { vendor }) => {
      const p = db.products.find((x) => x.id === a.product_id && x.vendorId === vendor.id);
      if (!p) return { error: 'Product not found. Call list_my_products to get valid ids.' };
      if (a.status === 'published' && p.images.length === 0) {
        return { error: 'This product has no photo yet. Ask the artisan to open it and add a real photo before publishing.' };
      }
      if (a.price != null) p.price = Math.max(1, Math.round(a.price));
      if (a.stock != null) p.stock = Math.max(0, a.stock);
      if (a.status) p.status = a.status as ProductStatus;
      if (p.status === 'published') ensureCertificate(p);
      if (a.title_en) p.title.en = a.title_en;
      if (a.title_hi) p.title.hi = a.title_hi;
      p.updatedAt = now();
      save();
      return { ok: true, product: { id: p.id, title: p.title.en, price: p.price, stock: p.stock, status: p.status } };
    },
  },
  list_orders: {
    label: () => label('Checked your orders', 'आपके ऑर्डर देखे'),
    run: ({ filter }, { vendor }) =>
      db.orders
        .filter((o) => o.vendorId === vendor.id)
        .filter((o) =>
          filter === 'all' ? true : filter === 'pending' ? o.status === 'placed' || o.status === 'accepted' : o.status === filter,
        )
        .map(orderView)
        .map((o) => ({
          id: o.id,
          product: o.product?.title.en,
          buyer: o.buyerName,
          city: o.address.city,
          quantity: o.quantity,
          amount: o.amount,
          status: o.status,
          payment: `${o.paymentMethod}:${o.paymentStatus}`,
          date: o.createdAt.slice(0, 10),
        })),
  },
  update_order: {
    label: (a) => label(`Updated order${a.status ? ` → ${a.status}` : ''}`, `ऑर्डर अपडेट किया${a.status ? ` → ${a.status}` : ''}`),
    run: (a, { vendor }) => {
      const o = db.orders.find((x) => x.id === a.order_id && x.vendorId === vendor.id);
      if (!o) return { error: 'Order not found. Call list_orders to get valid ids.' };
      if (a.status) o.status = a.status as OrderStatus;
      if (a.payment_received === true) o.paymentStatus = 'confirmed';
      o.updatedAt = now();
      save();
      return { ok: true, order: { id: o.id, status: o.status, paymentStatus: o.paymentStatus } };
    },
  },
  sales_summary: {
    label: () => label('Calculated your earnings', 'आपकी कमाई का हिसाब लगाया'),
    run: ({ period }, { vendor }) => vendorStats(vendor.id, period as Period),
  },
  fair_price: {
    label: () => label('Calculated a fair price', 'सही दाम निकाला'),
    run: ({ materials_cost, hours_spent }) => fairPrice(materials_cost, hours_spent),
  },
  share_text: {
    label: () => label('Prepared a message to share', 'शेयर करने के लिए संदेश तैयार किया'),
    run: ({ text, product_id }, { actions }) => {
      actions.push({ type: 'share', text, ...(product_id ? { productId: product_id } : {}) });
      return { ok: true, note: 'The share sheet will open on the phone after your reply.' };
    },
  },
  open_screen: {
    label: () => label('Opened the screen', 'स्क्रीन खोली'),
    run: ({ screen, product_id }, { actions }) => {
      actions.push(product_id ? { type: 'open_product', productId: product_id } : { type: 'open_screen', screen });
      return { ok: true, note: 'The app will navigate after your reply.' };
    },
  },
  get_insights: {
    label: () => label('Checked market insights', 'बाज़ार की जानकारी देखी'),
    run: (_a, { vendor }) => {
      const i = vendorInsights(vendor.id);
      return {
        upcoming_festivals: i.festivals.map((f) => ({ name: f.name.en, days_left: f.daysLeft, approx: !!f.approx, fits_my_products: f.matchesMe, idea: f.idea.en })),
        trending_categories: i.trending.map((t) => t.category),
        my_products: i.myProducts,
        tips: i.tips.map((t) => t.text.en),
      };
    },
  },
  list_requests: {
    label: () => label('Checked custom/bulk requests', 'कस्टम/थोक माँग देखीं'),
    run: ({ filter }, { vendor }) =>
      db.requests
        .filter((r) => r.vendorId === vendor.id && (filter === 'all' || r.status === filter))
        .map((r) => ({
          id: r.id,
          type: r.type,
          product: db.products.find((p) => p.id === r.productId)?.title.en,
          buyer: db.users.find((u) => u.id === r.buyerId)?.name,
          quantity: r.quantity,
          description: r.description,
          budget: r.budget ?? null,
          needed_by: r.neededBy ?? null,
          status: r.status,
          quote: r.quote ?? null,
        })),
  },
  send_quote: {
    label: (a) =>
      label(
        `Sent a quote${a.price_per_unit ? ` (Rs ${a.price_per_unit}/pc)` : ''}`,
        `दाम भेजा${a.price_per_unit ? ` (₹${a.price_per_unit}/पीस)` : ''}`,
      ),
    run: (a, { vendor, language }) => {
      const r = db.requests.find((x) => x.id === a.request_id && x.vendorId === vendor.id);
      if (!r) return { error: 'Request not found. Call list_requests first.' };
      const p = db.products.find((x) => x.id === r.productId);
      if (!p) return { error: 'Product not found' };
      const sug = suggestQuote(p, r);
      const sent = sendQuote(r, {
        pricePerUnit: a.price_per_unit ?? sug.pricePerUnit,
        days: a.days ?? sug.days,
        message: a.message ?? sug.message[language],
      });
      return { ok: true, quote: sent.quote };
    },
  },
  make_marketing_kit: {
    label: () => label('Made posters to share', 'शेयर करने के पोस्टर बनाए'),
    run: async ({ product_id }, { vendor, actions, base, language }) => {
      const p = db.products.find((x) => x.id === product_id && x.vendorId === vendor.id);
      if (!p) return { error: 'Product not found. Call list_my_products first.' };
      if (p.status !== 'published') return { error: 'Publish the product first.' };
      if (!p.images.length) return { error: 'The product needs a real photo first.' };
      await generateKit(p, language, base);
      actions.push({ type: 'open_kit', productId: p.id });
      return { ok: true, note: 'Kit screen will open with post, story and stall poster.' };
    },
  },
  update_profile: {
    label: () => label('Updated your profile', 'आपकी प्रोफ़ाइल अपडेट की'),
    run: (a, { vendor }) => {
      if (a.upi_id) vendor.upiId = a.upi_id.trim();
      if (a.craft) vendor.craft = a.craft;
      if (a.region) vendor.region = a.region;
      save();
      return { ok: true };
    },
  },
};

function instructions(vendor: User, language: Lang) {
  return `You are "Sahayak", the friendly shop assistant inside ShilpKosh, an app that helps Indian artisans sell handmade products.
You are talking to ${vendor.name}, a ${vendor.craft || 'craft'} artisan from ${vendor.region || 'India'}.
They may have low digital literacy and usually speak by voice, so:
- Reply in ${language === 'hi' ? 'simple spoken Hindi (Devanagari)' : 'simple English'} — short (1-3 sentences), warm, no markdown, no bullet lists, no emojis. Your reply is read aloud.
- Act, don't explain: use tools to look things up and make changes. Look up ids with list tools first; never ask the user for ids.
- Confirm what you changed with concrete numbers (price, order count, ₹ earned). Always write numbers with 0-9 digits (₹2600), never Devanagari digits.
- If they want to add/upload/sell a new product, call open_screen with new_listing and tell them to take a photo.
- For captions/messages, write the text yourself then call share_text. For posters/images to share, call make_marketing_kit.
- For "what should I make/sell", festival or business questions, call get_insights first and give 1-2 concrete actions.
- For custom or bulk/corporate requests: list_requests, then send_quote (use the suggested quote unless the artisan names a price).
- Money is in Indian rupees (₹). Today is ${new Date().toDateString()}.
- If a request is ambiguous (e.g. several products match), ask one short question.`;
}

export async function runSahayak(opts: {
  vendor: User;
  messages: ChatMessage[];
  language: Lang;
  base: string;
}): Promise<{ reply: string; actions: ClientAction[]; steps: AgentStep[] }> {
  const ctx: Ctx = { vendor: opts.vendor, actions: [], base: opts.base, language: opts.language };
  const steps: AgentStep[] = [];

  if (!hasOpenAI()) {
    return {
      reply:
        opts.language === 'hi'
          ? 'AI सहायक अभी चालू नहीं है। सर्वर पर OpenAI API key जोड़ें।'
          : 'The AI assistant is not configured yet. Add the OpenAI API key on the server.',
      actions: [],
      steps,
    };
  }

  const ai = openai();
  const model = config.openai.model;
  const history = opts.messages.slice(-12).map((m) => ({ role: m.role, content: m.content }));

  let res = await ai.responses.create({
    model,
    instructions: instructions(opts.vendor, opts.language),
    input: history,
    tools: TOOLS,
    reasoning: reasoningFor(model),
  });

  for (let i = 0; i < 8; i++) {
    const calls = res.output.filter((o): o is OpenAI.Responses.ResponseFunctionToolCall => o.type === 'function_call');
    if (calls.length === 0) break;

    const outputs: OpenAI.Responses.ResponseInputItem.FunctionCallOutput[] = [];
    for (const call of calls) {
      const handler = HANDLERS[call.name];
      let result: unknown;
      try {
        const args = JSON.parse(call.arguments || '{}');
        result = handler ? await handler.run(args, ctx) : { error: `Unknown tool ${call.name}` };
        if (handler) steps.push({ tool: call.name, label: handler.label(args) });
      } catch (err) {
        result = { error: (err as Error).message };
      }
      console.log(`[sahayak] ${call.name}(${call.arguments}) →`, JSON.stringify(result ?? null).slice(0, 200));
      outputs.push({ type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(result ?? null) });
    }

    res = await ai.responses.create({
      model,
      instructions: instructions(opts.vendor, opts.language),
      previous_response_id: res.id,
      input: outputs,
      tools: TOOLS,
      reasoning: reasoningFor(model),
    });
  }

  return {
    reply: res.output_text?.trim() || (opts.language === 'hi' ? 'हो गया।' : 'Done.'),
    actions: ctx.actions,
    steps,
  };
}
