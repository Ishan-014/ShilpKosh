/**
 * Public web pages opened from QR codes and share links (no app needed):
 *   /verify/:certId  → "Verified Handmade" certificate check
 *   /p/:productId    → product page with story + pay-by-UPI (for stall/exhibition buyers)
 */
import { Router, type Request } from 'express';
import { db } from './db.js';
import { baseUrl, esc } from './lib/web.js';
import { verifyCertificate } from './services/certificates.js';
import type { Product, User } from './types.js';

export const pages = Router();

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function layout(title: string, body: string, req: Request) {
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ShilpKosh</title>
<meta property="og:title" content="${esc(title)}"><meta property="og:site_name" content="ShilpKosh">
<style>
  :root{--bg:#FFF8EF;--card:#fff;--p:#C2410C;--t:#2B1608;--m:#7C6A5C;--g:#15803D;--gs:#DCFCE7;--r:#B91C1C;--rs:#FEE2E2;--b:#EADBC8}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font-family:"Nirmala UI","Noto Sans Devanagari",system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.5}
  .wrap{max-width:560px;margin:0 auto;padding:16px 16px 48px}
  .brand{display:flex;align-items:center;gap:8px;font-weight:800;color:var(--p);font-size:18px;margin:4px 0 16px}
  .card{background:var(--card);border-radius:20px;padding:20px;box-shadow:0 4px 16px rgba(91,52,18,.08);margin-bottom:16px}
  .hero{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:16px;display:block}
  h1{font-size:24px;line-height:1.25;margin:12px 0 4px}h2{font-size:15px;color:var(--m);font-weight:600;margin:0 0 12px}
  .price{font-size:28px;font-weight:900;margin:8px 0}
  .muted{color:var(--m);font-size:14px}.row{display:flex;gap:10px;align-items:center}
  .badge{display:inline-flex;gap:8px;align-items:center;font-weight:800;padding:10px 14px;border-radius:14px}
  .ok{background:var(--gs);color:var(--g)}.bad{background:var(--rs);color:var(--r)}
  .btn{display:block;text-align:center;text-decoration:none;font-weight:800;font-size:17px;padding:16px;border-radius:14px;background:var(--p);color:#fff;margin-top:12px}
  .btn.ghost{background:transparent;color:var(--p);border:2px solid var(--b)}
  dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}dt{color:var(--m);font-size:14px}dd{margin:0;font-weight:600}
  .story{font-style:italic}.mono{font-family:ui-monospace,Consolas,monospace;font-size:12px;word-break:break-all;color:var(--m)}
  footer{text-align:center;color:var(--m);font-size:13px;margin-top:24px}
</style></head><body><div class="wrap">
<div class="brand">🪔 शिल्पकोश · ShilpKosh</div>
${body}
<footer>ShilpKosh — handmade by Indian artisans · <a href="${esc(baseUrl(req))}/api/health" style="color:inherit">status</a></footer>
</div></body></html>`;
}

function upiHref(vendor: User | undefined, p: Product) {
  if (!vendor?.upiId) return null;
  const q = new URLSearchParams({ pa: vendor.upiId, pn: vendor.name, am: String(p.price), cu: 'INR', tn: `ShilpKosh ${p.title.en}`.slice(0, 50) });
  return `upi://pay?${q.toString()}`;
}

pages.get('/verify/:id', (req, res) => {
  const v = verifyCertificate(req.params.id);
  if (!v.ok) {
    const reasons = {
      not_found: ['Certificate not found', 'प्रमाणपत्र नहीं मिला'],
      bad_signature: ['Signature check failed — this certificate may be forged', 'हस्ताक्षर मेल नहीं खाता — यह प्रमाणपत्र नकली हो सकता है'],
      photo_changed: ['The product photo no longer matches the certified one', 'उत्पाद की फ़ोटो प्रमाणित फ़ोटो से मेल नहीं खाती'],
      product_removed: ['This product was removed by the artisan', 'कारीगर ने यह उत्पाद हटा दिया है'],
    }[v.reason];
    res.status(v.reason === 'not_found' ? 404 : 200).send(
      layout(
        'Not verified',
        `<div class="card"><div class="badge bad">✕ ${esc(reasons[1])}</div><p>${esc(reasons[0])}.</p>
         <p class="muted">Certificate: ${esc(req.params.id)}</p></div>`,
        req,
      ),
    );
    return;
  }
  const { cert, product: p } = v;
  const img = p.images[0]?.url;
  res.send(
    layout(
      `Verified handmade: ${p.title.en}`,
      `<div class="card">
        <div class="badge ok">✓ सत्यापित हस्तनिर्मित · Verified Handmade</div>
        ${img ? `<img class="hero" style="margin-top:16px" src="${esc(img)}" alt="">` : ''}
        <h1>${esc(p.title.hi)}</h1><h2>${esc(p.title.en)}</h2>
        <dl>
          <dt>Artisan · कारीगर</dt><dd>${esc(cert.artisanName)}</dd>
          <dt>Craft · कला</dt><dd>${esc(cert.craft)}</dd>
          ${cert.origin ? `<dt>Origin · स्थान</dt><dd>${esc(cert.origin)}</dd>` : ''}
          ${cert.materials.length ? `<dt>Materials</dt><dd>${esc(cert.materials.join(', '))}</dd>` : ''}
          ${cert.giCraft ? `<dt>GI tradition</dt><dd>${esc(cert.giCraft)} <span class="muted">(craft tradition has a Geographical Indication)</span></dd>` : ''}
          <dt>Certificate</dt><dd>${esc(cert.id)}</dd>
          <dt>Issued · जारी</dt><dd>${new Date(cert.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
        </dl>
        <a class="btn" href="/p/${esc(p.id)}">View & buy · देखें और खरीदें</a>
      </div>
      <div class="card"><p class="muted" style="margin-top:0">This record was digitally signed by ShilpKosh when the artisan published the product.
      The signature and the photo fingerprint were re-checked just now.</p>
      <div class="mono">fingerprint ${esc(cert.fingerprint.slice(0, 32))}…<br>signature ${esc(cert.signature.slice(0, 32))}…</div></div>`,
      req,
    ),
  );
});

pages.get('/p/:id', (req, res) => {
  const p = db.products.find((x) => x.id === req.params.id && x.status === 'published');
  if (!p) {
    res.status(404).send(layout('Not found', `<div class="card"><h1>Product not available</h1><p class="muted">उत्पाद उपलब्ध नहीं है।</p></div>`, req));
    return;
  }
  const vendor = db.users.find((u) => u.id === p.vendorId);
  const upi = upiHref(vendor, p);
  res.send(
    layout(
      p.title.en,
      `<div class="card">
        ${p.images[0] ? `<img class="hero" src="${esc(p.images[0].url)}" alt="">` : ''}
        ${p.certificateId ? `<a href="/verify/${esc(p.certificateId)}" style="text-decoration:none"><div class="badge ok" style="margin-top:14px">✓ Verified Handmade · ${esc(p.certificateId)}</div></a>` : ''}
        <h1>${esc(p.title.hi)}</h1><h2>${esc(p.title.en)}</h2>
        <div class="price">${inr(p.price)}</div>
        <p>${esc(p.description.hi)}</p><p class="muted">${esc(p.description.en)}</p>
        ${upi ? `<a class="btn" href="${esc(upi)}">UPI से ${inr(p.price)} भेजें · Pay via UPI</a><p class="muted" style="text-align:center">UPI ID: ${esc(vendor!.upiId!)}</p>` : ''}
      </div>
      <div class="card">
        <div class="row"><div><b>${esc(vendor?.name ?? '')}</b><div class="muted">${esc([vendor?.craft, vendor?.region].filter(Boolean).join(' · '))}</div></div></div>
        <p class="story">“${esc(p.story.hi)}”</p><p class="story muted">“${esc(p.story.en)}”</p>
      </div>`,
      req,
    ),
  );
});
