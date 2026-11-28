/**
 * `npm run check` — verifies the server configuration end to end:
 * OpenAI key, every model the app uses, the agents, voice in/out, background removal and (optionally) Razorpay.
 * Never prints secrets.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, hasOpenAI, ROOT_DIR } from './config.js';
import { db } from './db.js';
import { openai } from './lib/openai.js';
import { localPathFromUrl } from './lib/storage.js';
import { generateListing, extractProfile } from './agents/listingAgent.js';
import { runSahayak } from './agents/sahayakAgent.js';
import { aiAdvice } from './services/insights.js';
import { providerChain, removeBackground } from './services/backgroundRemoval.js';
import { normalizePhoto, toVisionDataUrl } from './services/imageStudio.js';
import { speak, transcribe } from './services/voice.js';
import { razorpayEnabled } from './services/payments.js';
import { seedIfEmpty } from './seed.js';
import sharp from 'sharp';

const results: { name: string; ok: boolean | null; detail: string }[] = [];
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const grey = (s: string) => `\x1b[90m${s}\x1b[0m`;

async function step(name: string, fn: () => Promise<string>, hint?: (e: Error) => string) {
  const started = Date.now();
  process.stdout.write(`… ${name}`);
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
    process.stdout.write(`\r${green('✓')} ${name} ${grey(`(${Date.now() - started} ms)`)} ${detail}\n`);
  } catch (err) {
    const e = err as Error & { status?: number };
    const msg = `${e.status ? `[${e.status}] ` : ''}${e.message}`.slice(0, 300);
    const extra = hint ? `\n    → ${hint(e)}` : '';
    results.push({ name, ok: false, detail: msg });
    process.stdout.write(`\r${red('✗')} ${name}\n    ${msg}${extra}\n`);
  }
}

function skip(name: string, why: string) {
  results.push({ name, ok: null, detail: why });
  console.log(`${grey('–')} ${name} ${grey(`(skipped: ${why})`)}`);
}

const modelHint = (model: string) => (e: Error & { status?: number }) =>
  e.status === 404 || /model/i.test(e.message)
    ? `Your OpenAI project may not have access to "${model}". Check platform.openai.com → Settings → Limits, or set a different model in server/.env.`
    : e.status === 401
      ? 'The API key is invalid. Create a new one at platform.openai.com/api-keys.'
      : e.status === 429
        ? 'Rate limit or no credits. Check Billing on platform.openai.com.'
        : 'See the error above.';

async function main() {
  console.log('\n🪔 ShilpKosh configuration check\n');
  const envFile = path.join(ROOT_DIR, '.env');
  console.log(`   .env file: ${fs.existsSync(envFile) ? envFile : red('missing — copy .env.example to .env')}`);
  await seedIfEmpty();
  const vendor = db.users.find((u) => u.role === 'vendor' && db.products.some((p) => p.vendorId === u.id));

  // ── OpenAI ────────────────────────────────────────────────────────────────
  if (!hasOpenAI()) {
    console.log(red('\n✗ OPENAI_API_KEY is empty in server/.env — the app runs in demo mode.'));
    console.log('  Add it like this (one line, no quotes):  OPENAI_API_KEY=sk-proj-...\n');
    results.push({ name: 'OpenAI key', ok: false, detail: 'missing' });
  } else {
    const k = config.openai.apiKey;
    console.log(`   OpenAI key: ${k.slice(0, 7)}…${k.slice(-4)} (${k.length} chars)\n`);

    await step('OpenAI key accepted', async () => {
      const list = await openai().models.list();
      const ids = new Set<string>();
      for await (const m of list) ids.add(m.id);
      const wanted = [config.openai.model, config.openai.fastModel, config.openai.transcribeModel, config.openai.ttsModel];
      const missing = wanted.filter((m) => !ids.has(m));
      return missing.length ? `(not listed for this key: ${missing.join(', ')} — tested below anyway)` : `(all ${wanted.length} models available)`;
    }, (e) => modelHint('')(e));

    await step(`Listing Agent — text + structured output (${config.openai.model})`, async () => {
      const d = await generateListing({
        transcript: 'यह हाथ से बनी मधुबनी पेंटिंग है, प्राकृतिक रंग, पाँच दिन लगे, सामग्री दो सौ रुपये',
        vendor,
      });
      if (!d.title.hi || !d.title.en || !d.story.hi) throw new Error('Listing came back incomplete');
      return `→ "${d.title.en}" / "${d.title.hi}", ₹${d.price}`;
    }, modelHint(config.openai.model));

    const seedProduct = db.products.find((p) => p.images[0]);
    const imgPath = seedProduct ? localPathFromUrl(seedProduct.images[0].originalUrl) : null;
    if (imgPath && fs.existsSync(imgPath)) {
      await step(`Listing Agent — photo understanding (vision)`, async () => {
        const d = await generateListing({ imageDataUrl: await toVisionDataUrl(fs.readFileSync(imgPath)), transcript: '', vendor });
        return `→ category "${d.category}", "${d.title.en}"`;
      }, modelHint(config.openai.model));
    } else skip('Listing Agent — vision', 'no product image found');

    await step(`Voice onboarding — profile extraction (${config.openai.fastModel})`, async () => {
      const p = await extractProfile('मेरा नाम सुनीता है, मैं मधुबनी पेंटिंग बनाती हूँ, दरभंगा बिहार से');
      if (!p.name) throw new Error('No name extracted');
      return `→ ${p.name} · ${p.craft} · ${p.region}`;
    }, modelHint(config.openai.fastModel));

    if (vendor) {
      await step(`Sahayak agent — tool calling (${config.openai.model})`, async () => {
        const r = await runSahayak({
          vendor,
          messages: [{ role: 'user', content: 'मेरे कितने उत्पाद हैं और कौन सा सबसे ज़्यादा देखा गया?' }],
          language: 'hi',
          base: `http://localhost:${config.port}`,
        });
        if (!r.steps.length) throw new Error(`Agent replied without using tools: "${r.reply}"`);
        return `→ used ${r.steps.map((s) => s.tool).join(', ')} · "${r.reply.slice(0, 80)}${r.reply.length > 80 ? '…' : ''}"`;
      }, modelHint(config.openai.model));

      await step(`Insights — AI plan (${config.openai.fastModel})`, async () => {
        const a = await aiAdvice(vendor.id, 'hi');
        if (!a) throw new Error('Empty advice');
        return `→ "${a.split('\n')[0].slice(0, 70)}…"`;
      }, modelHint(config.openai.fastModel));
    } else skip('Sahayak agent', 'no vendor in data (run npm run seed)');

    let ttsFile: string | null = null;
    await step(`Text-to-speech in Hindi (${config.openai.ttsModel})`, async () => {
      const url = await speak('नमस्ते! शिल्पकोश में आपका स्वागत है।', 'hi');
      ttsFile = localPathFromUrl(url);
      return `→ ${url} (${Math.round(fs.statSync(ttsFile!).size / 1024)} KB)`;
    }, (e) => `${modelHint(config.openai.ttsModel)(e)} The app falls back to the phone's own voice if this fails.`);

    if (ttsFile) {
      await step(`Speech-to-text in Hindi (${config.openai.transcribeModel})`, async () => {
        const text = await transcribe(fs.readFileSync(ttsFile!), 'speech.mp3', 'hi');
        if (!text) throw new Error('Empty transcript');
        return `→ "${text}"`;
      }, modelHint(config.openai.transcribeModel));
    } else skip('Speech-to-text', 'needs the text-to-speech sample');
  }

  // ── Background removal ─────────────────────────────────────────────────────
  const chain = providerChain();
  if (!chain.length) skip('Background removal', 'disabled (BG_REMOVAL_PROVIDER=none)');
  else {
    await step(`Background removal (${chain.join(' → ')})`, async () => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#6d4c41"/><rect x="40" y="40" width="160" height="220" fill="#90caf9"/><ellipse cx="400" cy="330" rx="150" ry="200" fill="#d84315"/></svg>`;
      const photo = await normalizePhoto(await sharp(Buffer.from(svg)).jpeg().toBuffer());
      const r = await removeBackground(photo);
      if (!r) throw new Error('All providers failed — photos will be framed without background removal');
      return `→ worked with "${r.provider}"`;
    }, () => 'Check PHOTOROOM_API_KEY / REMOVE_BG_API_KEY, or leave them empty to use the free local model.');
  }

  // ── Razorpay ─────────────────────────────────────────────────────────────
  if (!razorpayEnabled()) skip('Razorpay online payments', 'no keys (optional)');
  else {
    await step('Razorpay keys', async () => {
      const auth = 'Basic ' + Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/payment_links?count=1', { headers: { Authorization: auth } });
      if (!res.ok) throw Object.assign(new Error(`Razorpay rejected the keys (${res.status})`), { status: res.status });
      return `→ ${config.razorpay.keyId.startsWith('rzp_test_') ? 'test mode' : 'LIVE mode'}`;
    });
  }

  const failed = results.filter((r) => r.ok === false).length;
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${failed ? red(`${failed} problem(s)`) : green('All good')} — ${passed} passed, ${results.filter((r) => r.ok === null).length} skipped.\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
