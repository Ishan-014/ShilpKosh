# ShilpKosh — Setup & API Configuration

Everything runs on your laptop. The phone runs the app in **Expo Go** and talks to the server over the same Wi-Fi.

```
ShilpKosh/
├── server/   Node + Express API (agents, voice, image studio, data)
├── mobile/   React Native (Expo SDK 58) app
├── docs/     PLAN.md (phases), SETUP.md (this file)
└── start-shilpkosh.cmd   one-click start (Windows)
```

## ⚡ Fastest way (Windows)

1. Open `ShilpKosh\server\.env` in any editor and set your key on one line, without quotes:
   ```
   OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxx
   ```
2. Verify everything (OpenAI models, agents, Hindi voice in/out, background removal):
   ```powershell
   .\start-shilpkosh.cmd -Check
   ```
   Every line should show ✓. Each ✗ prints the reason and how to fix it.
3. Start the app: double-click `start-shilpkosh.cmd`, or run `.\start-shilpkosh.cmd -Web` to use it in the browser.
4. On your phone, on the same Wi-Fi, open **Expo Go** and scan the QR code shown in the **ShilpKosh app** window.

The sections below explain the same steps manually, plus every optional setting.

---

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20+ (tested on 24) | `node -v` |
| Expo Go app | Latest from Play Store / App Store | Must support **SDK 58** |
| Phone + laptop | **Same Wi-Fi network** | Hotspot from the phone also works |

---

## 2. Start the server

```powershell
cd ShilpKosh\server
npm install
copy .env.example .env      # then edit .env (see section 4)
npm run dev
```

The server prints something like:

```
🪔 ShilpKosh API on port 4000
   Network: http://192.168.0.102:4000   ← use this in mobile/.env (EXPO_PUBLIC_API_URL)
   OpenAI:  on (gpt-6.1-terra)
   BG removal chain: photoroom → local
```

Check it in a browser: `http://localhost:4000/api/health`.

* The first start creates **demo data**: 5 artisans and 9 products, so the reels are never empty.
  Run `npm run seed` (with the server stopped) to reset all data.
* Data lives in `server/data/db.json`, and images and audio in `server/uploads/`.

> **Windows firewall:** the first time Node listens on port 4000, Windows asks whether to allow it.
> Tick **Private networks** and click Allow, or the phone can't connect.

---

## 3. Start the mobile app

```powershell
cd ShilpKosh\mobile
npm install
```

Create `mobile/.env` with the **Network** URL the server printed:

```
EXPO_PUBLIC_API_URL=http://192.168.0.102:4000
```

```powershell
npx expo start
```

Scan the QR code with **Expo Go** (Android), or with the Camera app (iPhone).
If you change `.env`, restart with `npx expo start -c` to clear the cache.

**Quick check inside the app:** Profile → *Server* should show **Connected** and **AI on**.

Optional: `npx expo start --web` runs the app in a browser for quick UI checks.
The camera and native audio are best tested on a real phone.

---

## 4. API keys & configuration (`server/.env`)

### 4.1 OpenAI — required for AI features

1. Go to <https://platform.openai.com/api-keys>, click **Create new secret key** and copy it.
2. In `server/.env`:
   ```
   OPENAI_API_KEY=sk-...
   ```
3. Make sure your project has credits (Settings → Billing) and access to the models below
   (Settings → Limits → *Allowed models*).

| Variable | Default | Used for |
|---|---|---|
| `OPENAI_MODEL` | `gpt-6.1-terra` | Sahayak agent (tool calling), Listing Agent (photo understanding + bilingual writing) |
| `OPENAI_FAST_MODEL` | `gpt-6-luna` | Voice onboarding (profile extraction), cheap |
| `OPENAI_REASONING_EFFORT` | `low` | `none`/`low` = faster replies, `medium` = smarter |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-transcribe` | Speech-to-text for Hindi and English |
| `OPENAI_TTS_MODEL` | `gpt-4o-mini-tts` | Spoken replies and "Listen to story" |
| `OPENAI_TTS_VOICE` | `marin` | Also `cedar`, `coral`, `alloy`… |

Notes:
* All agent calls use the **Responses API** with function tools and Structured Outputs (JSON schema).
  If you switch to another model, pick one that supports *function calling + image input + structured outputs*.
  `gpt-6.2-sol` is the step up in quality, and `gpt-6-luna` is the cheapest.
* **TTS deprecation:** OpenAI shuts `gpt-4o-mini-tts` down on **6 Jan 2027**. If TTS fails, the app
  **falls back to the phone's built-in Hindi voice** (expo-speech) automatically, so nothing breaks.
* The OpenAI key stays on the server. The app never sees it.

**Without a key**, the app runs in **demo mode**: listings are generated from templates, the fair-price
calculator still works, and Sahayak replies that AI is off. Voice transcription needs the key.

**Rough cost per action** (check current pricing): a listing is about one vision call plus one short
transcription, which costs fractions of a rupee. A Sahayak turn is 1–3 model calls. Hackathon usage is tiny.

### 4.2 Background removal — pick one (or none)

The server tries providers in this order and falls back automatically:

| Provider | Quality | Cost | Setup |
|---|---|---|---|
| **Photoroom** (recommended for products) | Best, built for e-commerce product photos | Paid per image; check their pricing page for free and sandbox options | <https://www.photoroom.com/api> → sign up → Dashboard → API key → `PHOTOROOM_API_KEY=...` |
| **remove.bg** | Very good | Free account includes a small number of low-res "preview" calls; full-res uses credits | <https://www.remove.bg/api> → API key → `REMOVE_BG_API_KEY=...` |
| **Local model** (default, already installed) | Good | **Free, offline, no key** | Nothing to do. It uses `@imgly/background-removal-node` and takes about 2–3 s per photo on a laptop |

```
BG_REMOVAL_PROVIDER=auto        # auto | photoroom | removebg | local | none
PHOTOROOM_API_KEY=
REMOVE_BG_API_KEY=
STUDIO_BACKGROUND=#FFFFFF       # backdrop colour of the studio photo
```

After a cut-out, the server centres the product on a square studio backdrop with padding and a soft
shadow, using `sharp`. The original photo is always kept, and the app has a *Studio / Original* toggle.

### 4.3 Other settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | Server port |
| `FAIR_HOURLY_WAGE` | `100` | ₹/hour used by the fair-price calculator |

### 4.4 Payments (UPI)

Phase 1 needs **no payment gateway account**. Each artisan enters their own **UPI ID** in their profile.
When a buyer taps *Pay via UPI*, the phone opens GPay, PhonePe, Paytm or BHIM with the artisan's UPI ID and
the amount filled in (a `upi://pay` deep link). The money goes straight to the artisan, with no commission.
The buyer taps *I've paid*, and the artisan taps *Confirm payment received*.

> Use your own UPI ID for demos. The seed artisans have no UPI ID, so their products offer only Cash on Delivery.

### 4.5 Online payments with Razorpay (optional, Phase 2)

This adds a third checkout option, *Pay online* (card, UPI, netbanking), next to direct UPI and Cash on Delivery.

1. Sign up at <https://dashboard.razorpay.com> and switch to **Test mode**.
2. Go to Settings → API Keys → **Generate Test Key**, then copy the Key ID and Key Secret.
3. In `server/.env`:
   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```
4. Restart the server. `/api/health` now shows `"razorpay": true`, and checkout shows *Pay online*.

How it works: the server creates a **Payment Link**, and the app opens it in the browser. When the buyer comes back
(or taps *I've paid — check*), the server asks Razorpay for the status and marks the order paid. No webhook or public URL
is needed. In test mode, use Razorpay's published test card or UPI ID from their docs.
Money lands in the **platform's** Razorpay account. Paying artisans out automatically (Razorpay Route) is Phase 3.

### 4.6 QR codes, certificates and public pages (Phase 2)

Every published product gets a **Verified Handmade** certificate, and its QR code opens public web pages served by the same server:

| Page | Purpose |
|---|---|
| `/verify/SK-2026-XXXXXX` | Re-checks the certificate signature and the photo fingerprint, and shows artisan, craft, origin and GI tradition |
| `/p/<productId>` | Product page for people **without the app** (stall/exhibition visitors), with story and **Pay via UPI** |

| Variable | Default | Meaning |
|---|---|---|
| `PUBLIC_BASE_URL` | empty | The URL put **inside QR codes**. Empty means the address the phone used (e.g. `http://192.168.0.102:4000`), which works for phones **on the same Wi-Fi**. For QR codes that work anywhere, deploy the server or use a tunnel (e.g. `cloudflared tunnel --url http://localhost:4000`) and set this to that HTTPS URL, then regenerate posters |
| `CERT_SECRET` | auto | Signing secret. Generated into `server/data/cert.secret` on first run. Keep it the same, or old certificates stop verifying |

### 4.7 Real photos for the demo data

The reels feed shows **only real product photos**. A product cannot be published without one.
For the 9 demo products, put your own photos in `server/seed-photos/` using the file names listed in
[server/seed-photos/README.md](../server/seed-photos/README.md) (extra angles: `-2`, `-3`…). Then stop the server and run `npm run seed`.
Each photo gets the same background clean-up as in the app. Products without a photo keep a plain placeholder pattern
until you add one, so for the real demo either add photos or delete those demo products and list real ones from the app.

---

## 5. Demo checklist

1. Server running, `/api/health` shows `"ai": true`.
2. Phone on the same Wi-Fi, Profile → Server shows **Connected · AI on**.
3. Make one artisan account with **your UPI ID** and one buyer account. *Log out / switch role*
   in Profile lets you switch on one phone.
4. Keep 2–3 real craft items nearby to photograph. A plain table works, because the background gets removed.
5. Practise the voice lines from `docs/PLAN.md → Demo script`.

---

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| App says *Cannot reach the ShilpKosh server* | Wrong IP in `mobile/.env`, a different Wi-Fi, or Windows Firewall blocking Node. Open `http://<IP>:4000/api/health` in the **phone's browser** to test, then restart Expo with `-c` |
| Expo Go says the project SDK is incompatible | Update Expo Go. The project uses SDK 58 |
| `OPENAI_API_KEY is not set` | Add the key to `server/.env` and restart the server |
| OpenAI `model_not_found` / 403 | Your project lacks access to that model. Set `OPENAI_MODEL` to one you have, such as `gpt-6-luna` or `gpt-5.6-terra` |
| Hindi speech transcribed poorly | Speak closer to the mic. You can always edit the text box before creating the listing |
| Background removal slow the first time | The local model loads on the first call. Later calls are faster. Add a Photoroom key for speed |
| No sound on iPhone | Turn off silent mode, or raise the volume |
| Start fresh | Stop the server, then run `npm run seed` in `server/` |

---

## 7. Useful commands

```powershell
# server
npm run dev         # start with auto-reload
npm run seed        # reset data to the demo seed (stop the server first)
npm run check       # verify OpenAI key, models, agents, voice, background removal
npm run typecheck

# mobile
npx expo start      # dev server + QR for Expo Go
npx expo start -c   # same, clearing the cache (after .env changes)
npm run typecheck
```
