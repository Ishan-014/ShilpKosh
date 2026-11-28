import fs from 'node:fs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { config, hasOpenAI } from './config.js';
import { db, newId, now, save } from './db.js';
import { extractProfile, generateListing } from './agents/listingAgent.js';
import { runSahayak, type ChatMessage } from './agents/sahayakAgent.js';
import { localPathFromUrl } from './lib/storage.js';
import { orderView, productView, publicVendor, vendorStats, type Period } from './lib/market.js';
import { providerChain } from './services/backgroundRemoval.js';
import { processProductImage, toVisionDataUrl } from './services/imageStudio.js';
import { speak, transcribe } from './services/voice.js';
import { ensureCertificate, qrPng } from './services/certificates.js';
import { aiAdvice, vendorInsights } from './services/insights.js';
import { generateKit } from './services/marketingKit.js';
import { createPaymentLink, paymentLinkStatus, razorpayEnabled } from './services/payments.js';
import { sendQuote, suggestQuote } from './services/quotes.js';
import { baseUrl } from './lib/web.js';
import { CATEGORIES, type Lang, type Order, type Product, type ProductImage, type QuoteRequest, type User } from './types.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

export const MAX_PHOTOS = 6;
/** Only accept image records that point at files we stored (no arbitrary URLs in the feed). */
const isOurImage = (i: unknown): i is ProductImage =>
  !!i && typeof (i as ProductImage).url === 'string' && !!localPathFromUrl((i as ProductImage).url) &&
  typeof (i as ProductImage).originalUrl === 'string' && !!localPathFromUrl((i as ProductImage).originalUrl);

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}

/** Prototype auth: the app sends its user id in `x-user-id`. (Phase 2: phone OTP + JWT.) */
function identify(req: Request, _res: Response, next: NextFunction) {
  const id = req.header('x-user-id');
  if (id) req.user = db.users.find((u) => u.id === id);
  next();
}
function me(req: Request): User {
  if (!req.user) throw new HttpError(401, 'Not signed in');
  return req.user;
}
function vendorMe(req: Request): User {
  const u = me(req);
  if (u.role !== 'vendor') throw new HttpError(403, 'Only artisans can do this');
  return u;
}
const lang = (v: unknown): Lang => (v === 'en' ? 'en' : 'hi');
const ownProduct = (req: Request) => {
  const u = vendorMe(req);
  const p = db.products.find((x) => x.id === req.params.id);
  if (!p || p.vendorId !== u.id) throw new HttpError(404, 'Product not found');
  return p;
};
function audioName(file: Express.Multer.File) {
  const ext = file.originalname.split('.').pop() || 'm4a';
  return `speech.${ext}`;
}

export const api = Router();
api.use(identify);

// ── Health ───────────────────────────────────────────────────────────────────
api.get('/health', (_req, res) => {
  res.json({
    ok: true,
    ai: hasOpenAI(),
    model: config.openai.model,
    bgProviders: providerChain(),
    ttsAvailable: hasOpenAI(),
    razorpay: razorpayEnabled(),
    counts: { users: db.users.length, products: db.products.length, orders: db.orders.length },
  });
});

// ── Users ────────────────────────────────────────────────────────────────────
api.post('/users', (req, res) => {
  const b = req.body ?? {};
  if (b.role !== 'vendor' && b.role !== 'buyer') throw new HttpError(400, 'role must be vendor or buyer');
  if (!String(b.name ?? '').trim()) throw new HttpError(400, 'name is required');
  const user: User = {
    id: newId(b.role === 'vendor' ? 'ven' : 'buy'),
    role: b.role,
    name: String(b.name).trim(),
    phone: b.phone ? String(b.phone) : undefined,
    language: lang(b.language),
    craft: b.craft || undefined,
    region: b.region || undefined,
    bio: b.bio || undefined,
    upiId: b.upiId || undefined,
    wishlist: [],
    createdAt: now(),
  };
  db.users.push(user);
  save();
  res.status(201).json(user);
});

api.get('/users/me', (req, res) => res.json(me(req)));

api.patch('/users/me', (req, res) => {
  const u = me(req);
  const b = req.body ?? {};
  for (const k of ['name', 'phone', 'craft', 'region', 'upiId', 'bio', 'avatarUrl'] as const) {
    if (b[k] !== undefined) (u as unknown as Record<string, unknown>)[k] = b[k];
  }
  if (b.language) u.language = lang(b.language);
  save();
  res.json(u);
});

/** Voice onboarding: audio of the artisan introducing themself → profile fields. */
api.post('/onboarding/voice', upload.single('audio'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'audio file is required');
  const transcript = await transcribe(req.file.buffer, audioName(req.file), lang(req.body.language));
  const profile = await extractProfile(transcript);
  res.json({ transcript, profile });
});

// ── Feed / products ──────────────────────────────────────────────────────────
api.get('/feed', (req, res) => {
  const category = req.query.category as string | undefined;
  const viewer = req.user?.id;
  // Personalisation: boost categories and crafts this viewer has liked.
  const liked = viewer ? db.likes.filter((l) => l.userId === viewer).map((l) => db.products.find((p) => p.id === l.productId)).filter(Boolean) as Product[] : [];
  const catAffinity = new Map<string, number>();
  const craftAffinity = new Map<string, number>();
  for (const lp of liked) {
    catAffinity.set(lp.category, (catAffinity.get(lp.category) ?? 0) + 1);
    craftAffinity.set(lp.craft.toLowerCase(), (craftAffinity.get(lp.craft.toLowerCase()) ?? 0) + 1);
  }
  const list = db.products
    // The feed shows real product photos only.
    .filter((p) => p.status === 'published' && p.images.length > 0 && (!category || category === 'all' || p.category === category))
    .map((p) => {
      const ageHours = (Date.now() - new Date(p.createdAt).getTime()) / 3.6e6;
      // Freshness + popularity + personal affinity + a little randomness so every artisan gets visibility.
      const affinity = Math.min(12, (catAffinity.get(p.category) ?? 0) * 3 + (craftAffinity.get(p.craft.toLowerCase()) ?? 0) * 4);
      const alreadyLiked = viewer && db.likes.some((l) => l.userId === viewer && l.productId === p.id) ? -8 : 0;
      const score = 50 / (1 + ageHours / 24) + Math.log1p(p.likes) * 4 + Math.log1p(p.views) + affinity + alreadyLiked + Math.random() * 6;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(({ p }) => productView(p, viewer));
  res.json(list);
});

api.get('/products', (req, res) => {
  const { q, category, vendorId, mine } = req.query as Record<string, string | undefined>;
  const viewer = req.user?.id;
  const needle = q?.trim().toLowerCase();
  let list: Product[];
  if (mine === '1') {
    const u = vendorMe(req);
    list = db.products.filter((p) => p.vendorId === u.id);
  } else {
    list = db.products.filter((p) => p.status === 'published');
  }
  if (vendorId) list = list.filter((p) => p.vendorId === vendorId);
  if (category && category !== 'all') list = list.filter((p) => p.category === category);
  if (needle) {
    list = list.filter((p) => {
      const vendor = db.users.find((u) => u.id === p.vendorId);
      return [p.title.en, p.title.hi, p.craft, p.origin, ...p.tags, ...p.materials, vendor?.name ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }
  list = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(list.map((p) => productView(p, viewer)));
});

api.get('/products/:id', (req, res) => {
  const p = db.products.find((x) => x.id === req.params.id);
  if (!p || (p.status !== 'published' && p.vendorId !== req.user?.id)) throw new HttpError(404, 'Product not found');
  res.json(productView(p, req.user?.id));
});

api.post('/products/:id/view', (req, res) => {
  const p = db.products.find((x) => x.id === req.params.id);
  if (p && p.vendorId !== req.user?.id) {
    p.views += 1;
    save();
  }
  res.json({ views: p?.views ?? 0 });
});

api.post('/products/:id/like', (req, res) => {
  const u = me(req);
  const p = db.products.find((x) => x.id === req.params.id);
  if (!p) throw new HttpError(404, 'Product not found');
  const i = db.likes.findIndex((l) => l.userId === u.id && l.productId === p.id);
  if (i >= 0) {
    db.likes.splice(i, 1);
    p.likes = Math.max(0, p.likes - 1);
  } else {
    db.likes.push({ userId: u.id, productId: p.id });
    p.likes += 1;
  }
  save();
  res.json({ liked: i < 0, likes: p.likes });
});

api.get('/wishlist', (req, res) => {
  const u = me(req);
  const ids = new Set(db.likes.filter((l) => l.userId === u.id).map((l) => l.productId));
  res.json(db.products.filter((p) => ids.has(p.id) && p.status === 'published').map((p) => productView(p, u.id)));
});

api.patch('/products/:id', (req, res) => {
  const p = ownProduct(req);
  const b = req.body ?? {};
  const fields = [
    'title', 'description', 'story', 'category', 'craft', 'tags', 'materials', 'origin',
    'price', 'stock', 'status', 'captions', 'images', 'materialsCost', 'hoursSpent',
  ] as const;
  if (b.images !== undefined) {
    // Reorder / remove photos (first = cover). New photos are added via POST /products/:id/images.
    if (!Array.isArray(b.images)) throw new HttpError(400, 'images must be an array');
    const known = new Set(p.images.map((i) => i.url));
    b.images = b.images.filter((i: ProductImage) => isOurImage(i) && known.has(i.url));
  }
  if (b.status === 'published' && (b.images ?? p.images).length === 0) {
    throw new HttpError(400, 'Add at least one real photo of the product before publishing');
  }
  for (const k of fields) if (b[k] !== undefined) (p as unknown as Record<string, unknown>)[k] = b[k];
  if (!CATEGORIES.includes(p.category)) p.category = 'other';
  p.price = Math.max(0, Math.round(Number(p.price) || 0));
  p.stock = Math.max(0, Math.round(Number(p.stock) || 0));
  if (p.status === 'published') ensureCertificate(p);
  p.updatedAt = now();
  save();
  res.json(productView(p, req.user?.id));
});

/** Add another real photo to a product (background cleaned like the first one). */
api.post('/products/:id/images', upload.single('image'), async (req, res) => {
  const p = ownProduct(req);
  if (!req.file) throw new HttpError(400, 'image file is required');
  if (p.images.length >= MAX_PHOTOS) throw new HttpError(400, `Up to ${MAX_PHOTOS} photos per product`);
  const img = await processProductImage(req.file.buffer, { removeBg: req.body.removeBg !== 'false' });
  p.images.push(img);
  p.updatedAt = now();
  save();
  res.status(201).json(productView(p, req.user?.id));
});

api.delete('/products/:id', (req, res) => {
  const p = ownProduct(req);
  db.products.splice(db.products.indexOf(p), 1);
  save();
  res.json({ ok: true });
});

api.get('/vendors/me/stats', (req, res) => {
  const u = vendorMe(req);
  res.json(vendorStats(u.id, (req.query.period as Period) || 'all'));
});

api.get('/vendors/:id', (req, res) => {
  const v = db.users.find((u) => u.id === req.params.id && u.role === 'vendor');
  if (!v) throw new HttpError(404, 'Artisan not found');
  const products = db.products.filter((p) => p.vendorId === v.id && p.status === 'published');
  res.json({
    vendor: publicVendor(v),
    stats: { products: products.length, likes: products.reduce((s, p) => s + p.likes, 0) },
    products: products.map((p) => productView(p, req.user?.id)),
  });
});

// ── AI: image studio, voice, listing agent, Sahayak ──────────────────────────
api.post('/images/process', upload.single('image'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'image file is required');
  const result = await processProductImage(req.file.buffer, { removeBg: req.body.removeBg !== 'false' });
  res.json(result);
});

api.post('/voice/transcribe', upload.single('audio'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'audio file is required');
  const text = await transcribe(req.file.buffer, audioName(req.file), lang(req.body.language));
  res.json({ text });
});

api.post('/voice/speak', async (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) throw new HttpError(400, 'text is required');
  res.json({ url: await speak(text, lang(req.body.language)) });
});

/**
 * Listing Agent. Body: { images: ProductImage[] (or legacy `image`), transcript, note }.
 * Creates a draft product the vendor can review, edit and publish.
 */
api.post('/listing/generate', async (req, res) => {
  const vendor = vendorMe(req);
  const b = req.body ?? {};
  const images: ProductImage[] = (Array.isArray(b.images) ? b.images : b.image ? [b.image] : []).filter(isOurImage).slice(0, MAX_PHOTOS);
  let imageDataUrl: string | undefined;
  const original = images[0] ? localPathFromUrl(images[0].originalUrl) : null;
  if (original && fs.existsSync(original)) imageDataUrl = await toVisionDataUrl(fs.readFileSync(original));

  const draft = await generateListing({
    imageDataUrl,
    transcript: String(b.transcript ?? ''),
    note: String(b.note ?? ''),
    vendor,
  });

  const product: Product = {
    id: newId('prd'),
    vendorId: vendor.id,
    status: 'draft',
    title: draft.title,
    description: draft.description,
    story: draft.story,
    category: draft.category,
    craft: draft.craft,
    tags: draft.tags,
    materials: draft.materials,
    origin: draft.origin,
    price: draft.price,
    materialsCost: draft.materialsCost,
    hoursSpent: draft.hoursSpent,
    priceReasoning: draft.priceReasoning,
    stock: 1,
    // Only real photos the artisan took — a product can't be published without one.
    images,
    captions: draft.captions,
    transcript: b.transcript || undefined,
    likes: 0,
    views: 0,
    createdAt: now(),
    updatedAt: now(),
  };
  db.products.push(product);
  save();
  res.status(201).json({ product: productView(product, vendor.id), photoTips: draft.photoTips });
});

api.post('/agent/chat', async (req, res) => {
  const vendor = vendorMe(req);
  const messages = (Array.isArray(req.body?.messages) ? req.body.messages : []) as ChatMessage[];
  const clean = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!clean.length || clean[clean.length - 1].role !== 'user') throw new HttpError(400, 'last message must be from user');
  res.json(await runSahayak({ vendor, messages: clean, language: lang(req.body.language), base: baseUrl(req) }));
});

// ── Orders ───────────────────────────────────────────────────────────────────
api.post('/orders', (req, res) => {
  const buyer = me(req);
  const b = req.body ?? {};
  const p = db.products.find((x) => x.id === b.productId && x.status === 'published');
  if (!p) throw new HttpError(404, 'Product not available');
  if (p.vendorId === buyer.id) throw new HttpError(400, 'You cannot order your own product');
  const quantity = Math.max(1, Math.round(Number(b.quantity) || 1));
  if (p.stock < quantity) throw new HttpError(409, 'Not enough stock');
  const a = b.address ?? {};
  for (const k of ['name', 'phone', 'line', 'city', 'pincode']) {
    if (!String(a[k] ?? '').trim()) throw new HttpError(400, `address.${k} is required`);
  }
  const order: Order = {
    id: newId('ord'),
    productId: p.id,
    vendorId: p.vendorId,
    buyerId: buyer.id,
    quantity,
    unitPrice: p.price,
    amount: p.price * quantity,
    status: 'placed',
    paymentMethod: paymentMethodOf(b.paymentMethod),
    paymentStatus: 'pending',
    address: { name: a.name, phone: a.phone, line: a.line, city: a.city, pincode: a.pincode },
    note: b.note || undefined,
    createdAt: now(),
    updatedAt: now(),
  };
  p.stock -= quantity;
  db.orders.push(order);
  save();
  res.status(201).json(orderView(order));
});

api.get('/orders', (req, res) => {
  const u = me(req);
  const list = db.orders
    .filter((o) => (u.role === 'vendor' ? o.vendorId === u.id : o.buyerId === u.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(list.map(orderView));
});

api.patch('/orders/:id', (req, res) => {
  const u = me(req);
  const o = db.orders.find((x) => x.id === req.params.id);
  if (!o || (o.vendorId !== u.id && o.buyerId !== u.id)) throw new HttpError(404, 'Order not found');
  const { status, paymentStatus } = req.body ?? {};
  if (status && !ORDER_STATUSES.includes(status)) throw new HttpError(400, 'invalid status');
  if (paymentStatus && !PAYMENT_STATUSES.includes(paymentStatus)) throw new HttpError(400, 'invalid paymentStatus');
  const isVendor = o.vendorId === u.id;
  if (isVendor) {
    if (status) o.status = status;
    if (paymentStatus) o.paymentStatus = paymentStatus;
  } else {
    if (paymentStatus === 'buyer_marked_paid') o.paymentStatus = 'buyer_marked_paid';
    if (status === 'cancelled') {
      if (o.status !== 'placed') throw new HttpError(409, 'Order already accepted; contact the artisan');
      o.status = 'cancelled';
    }
  }
  if (status === 'cancelled' && !o.requestId) {
    const p = db.products.find((x) => x.id === o.productId);
    if (p) p.stock += o.quantity;
  }
  o.updatedAt = now();
  save();
  res.json(orderView(o));
});

const ORDER_STATUSES = ['placed', 'accepted', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_STATUSES = ['pending', 'buyer_marked_paid', 'confirmed'];
function paymentMethodOf(v: unknown): Order['paymentMethod'] {
  if (v === 'cod') return 'cod';
  if (v === 'online') {
    if (!razorpayEnabled()) throw new HttpError(400, 'Online payments are not configured on this server');
    return 'online';
  }
  return 'upi';
}

/** Online payment (Razorpay): create / reuse a hosted payment link for the order. */
api.post('/orders/:id/pay-online', async (req, res) => {
  const u = me(req);
  const o = db.orders.find((x) => x.id === req.params.id && x.buyerId === u.id);
  if (!o) throw new HttpError(404, 'Order not found');
  if (!razorpayEnabled()) throw new HttpError(400, 'Online payments are not configured on this server');
  if (o.paymentStatus === 'confirmed') throw new HttpError(409, 'Order is already paid');
  if (!o.paymentLink) {
    const p = db.products.find((x) => x.id === o.productId);
    o.paymentLink = await createPaymentLink(o, u, p?.title.en ?? 'Handmade product');
    o.paymentMethod = 'online';
    save();
  }
  res.json({ url: o.paymentLink.url });
});

/** Checks Razorpay and marks the order paid when the link is paid (no public webhook URL needed). */
api.get('/orders/:id/payment-status', async (req, res) => {
  const u = me(req);
  const o = db.orders.find((x) => x.id === req.params.id && (x.buyerId === u.id || x.vendorId === u.id));
  if (!o) throw new HttpError(404, 'Order not found');
  if (o.paymentLink && o.paymentStatus !== 'confirmed' && razorpayEnabled()) {
    const status = await paymentLinkStatus(o.paymentLink.id);
    if (status === 'paid') {
      o.paymentStatus = 'confirmed';
      o.updatedAt = now();
      save();
    }
  }
  res.json(orderView(o));
});

// ── Trust: authenticity certificates & QR codes ──────────────────────────────
api.get('/products/:id/certificate', (req, res) => {
  const p = db.products.find((x) => x.id === req.params.id);
  if (!p || (p.status !== 'published' && p.vendorId !== req.user?.id)) throw new HttpError(404, 'Product not found');
  if (p.status !== 'published' && !p.certificateId) throw new HttpError(409, 'Publish the product to get its certificate');
  const cert = ensureCertificate(p);
  const base = baseUrl(req);
  res.json({
    certificate: { ...cert, signature: undefined },
    verifyUrl: `${base}/verify/${cert.id}`,
    productUrl: `${base}/p/${p.id}`,
    qrUrl: `/api/qr.png?url=${encodeURIComponent(`${base}/p/${p.id}`)}`,
  });
});

/** QR code PNG for our own public links only. */
api.get('/qr.png', async (req, res) => {
  const url = String(req.query.url ?? '');
  const base = baseUrl(req);
  if (!url.startsWith(`${base}/p/`) && !url.startsWith(`${base}/verify/`)) throw new HttpError(400, 'Only ShilpKosh links');
  res.type('png').set('Cache-Control', 'public, max-age=86400').send(await qrPng(url, 600));
});

// ── Marketing kit (share images for Instagram / WhatsApp / printed stall poster) ─
api.post('/products/:id/kit', async (req, res) => {
  const p = ownProduct(req);
  if (p.status !== 'published') throw new HttpError(409, 'Publish the product first');
  if (!p.images.length) throw new HttpError(409, 'Add a real photo first');
  const kit = await generateKit(p, lang(req.body?.language), baseUrl(req));
  res.json({ kit, productUrl: `${baseUrl(req)}/p/${p.id}` });
});

// ── Custom orders & bulk (B2B / corporate gifting) quotes ────────────────────
function requestView(r: QuoteRequest) {
  const p = db.products.find((x) => x.id === r.productId);
  const buyer = db.users.find((u) => u.id === r.buyerId);
  const vendor = db.users.find((u) => u.id === r.vendorId);
  return {
    ...r,
    product: p ? { id: p.id, title: p.title, image: p.images[0]?.url ?? null, price: p.price } : null,
    buyerName: buyer?.name ?? '',
    vendorName: vendor?.name ?? '',
  };
}

api.post('/requests', (req, res) => {
  const buyer = me(req);
  const b = req.body ?? {};
  const p = db.products.find((x) => x.id === b.productId && x.status === 'published');
  if (!p) throw new HttpError(404, 'Product not available');
  if (p.vendorId === buyer.id) throw new HttpError(400, 'This is your own product');
  const description = String(b.description ?? '').trim();
  if (!description) throw new HttpError(400, 'Describe what you need');
  const r: QuoteRequest = {
    id: newId('req'),
    type: b.type === 'bulk' ? 'bulk' : 'custom',
    productId: p.id,
    vendorId: p.vendorId,
    buyerId: buyer.id,
    quantity: Math.max(1, Math.min(10000, Math.round(Number(b.quantity) || 1))),
    description: description.slice(0, 2000),
    budget: Number(b.budget) > 0 ? Math.round(Number(b.budget)) : undefined,
    neededBy: b.neededBy ? String(b.neededBy).slice(0, 40) : undefined,
    status: 'open',
    createdAt: now(),
    updatedAt: now(),
  };
  db.requests.push(r);
  save();
  res.status(201).json(requestView(r));
});

api.get('/requests', (req, res) => {
  const u = me(req);
  const list = db.requests
    .filter((r) => (u.role === 'vendor' ? r.vendorId === u.id : r.buyerId === u.id))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json(list.map(requestView));
});

const ownRequest = (req: Request) => {
  const u = vendorMe(req);
  const r = db.requests.find((x) => x.id === req.params.id && x.vendorId === u.id);
  if (!r) throw new HttpError(404, 'Request not found');
  return r;
};

api.get('/requests/:id/suggest', (req, res) => {
  const r = ownRequest(req);
  const p = db.products.find((x) => x.id === r.productId);
  if (!p) throw new HttpError(404, 'Product not found');
  res.json(suggestQuote(p, r));
});

api.post('/requests/:id/quote', (req, res) => {
  const r = ownRequest(req);
  const b = req.body ?? {};
  if (!(Number(b.pricePerUnit) > 0)) throw new HttpError(400, 'pricePerUnit is required');
  res.json(requestView(sendQuote(r, { pricePerUnit: Number(b.pricePerUnit), days: Number(b.days) || 7, message: String(b.message ?? '') })));
});

api.post('/requests/:id/decline', (req, res) => {
  const u = me(req);
  const r = db.requests.find((x) => x.id === req.params.id && (x.vendorId === u.id || x.buyerId === u.id));
  if (!r) throw new HttpError(404, 'Request not found');
  if (r.status === 'accepted') throw new HttpError(409, 'Already accepted');
  r.status = 'declined';
  r.updatedAt = now();
  save();
  res.json(requestView(r));
});

/** Buyer accepts the quote → becomes a normal order (made to order, so stock is not used). */
api.post('/requests/:id/accept', (req, res) => {
  const buyer = me(req);
  const r = db.requests.find((x) => x.id === req.params.id && x.buyerId === buyer.id);
  if (!r) throw new HttpError(404, 'Request not found');
  if (r.status !== 'quoted' || !r.quote) throw new HttpError(409, 'No quote to accept yet');
  const b = req.body ?? {};
  const a = b.address ?? {};
  for (const k of ['name', 'phone', 'line', 'city', 'pincode']) {
    if (!String(a[k] ?? '').trim()) throw new HttpError(400, `address.${k} is required`);
  }
  const order: Order = {
    id: newId('ord'),
    productId: r.productId,
    vendorId: r.vendorId,
    buyerId: buyer.id,
    quantity: r.quantity,
    unitPrice: r.quote.pricePerUnit,
    amount: r.quote.total,
    status: 'accepted',
    paymentMethod: paymentMethodOf(b.paymentMethod),
    paymentStatus: 'pending',
    address: { name: a.name, phone: a.phone, line: a.line, city: a.city, pincode: a.pincode },
    note: `${r.type === 'bulk' ? 'Bulk' : 'Custom'} order: ${r.description}`.slice(0, 500),
    requestId: r.id,
    createdAt: now(),
    updatedAt: now(),
  };
  db.orders.push(order);
  r.status = 'accepted';
  r.orderId = order.id;
  r.updatedAt = now();
  save();
  res.status(201).json({ request: requestView(r), order: orderView(order) });
});

// ── Insights ─────────────────────────────────────────────────────────────────
api.get('/vendors/me/insights', async (req, res) => {
  const u = vendorMe(req);
  const data = vendorInsights(u.id);
  const advice = req.query.ai === '1' ? await aiAdvice(u.id, lang(req.query.lang)) : null;
  res.json({ ...data, advice });
});

// ── Errors ───────────────────────────────────────────────────────────────────
export function errorHandler(err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) {
  const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ error: err.message || 'Something went wrong' });
}
