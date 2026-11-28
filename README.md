# 🪔 ShilpKosh (शिल्पकोश)

**Voice-first, Hindi-first, agentic marketplace app for Indian artisans.**
Photo + a few spoken sentences becomes a professional bilingual listing in about a minute. Every product
gets discovered through an Instagram-style reels feed, and buyers pay the artisan directly over UPI.

| | |
|---|---|
| 📱 App | React Native (Expo SDK 58, expo-router), Hindi + English |
| 🧠 AI | OpenAI Responses API: tool-calling **Sahayak** agent and **Listing Agent** (vision + structured output), speech-to-text, text-to-speech |
| 🖼️ Image studio | Background removal (Photoroom → remove.bg → free local model) + `sharp` studio compositing |
| 🗄️ Server | Node + Express, JSON-file DB (Phase 1) |

## Features (Phase 1)

**Artisan**
- Voice onboarding: say your name, craft and village, and the profile fills itself
- **Add product in 60 s:** photo → hold mic and describe it → the agent cleans the photo, writes title, description and
  story in Hindi + English, suggests a fair price (materials + labour + profit) and writes Instagram/WhatsApp posts
- **Sahayak** voice assistant that runs the shop: *"मेरी पेंटिंग का दाम 2500 कर दो"*, *"कौन से ऑर्डर बाकी हैं?"*,
  *"इस हफ़्ते कितनी कमाई हुई?"*, *"इंस्टाग्राम पोस्ट लिखो"*
- Dashboard (earnings, pending orders, views, likes), order management, UPI ID for direct payments

**Buyer**
- **Reels**: full-screen vertical swipe, slow-zoom motion, double-tap to like, listen to the artisan's story, share, buy
- Explore with search and categories, product page with "Meet the maker", artisan profile, wishlist
- Checkout → **Pay via UPI** (GPay/PhonePe/Paytm open with the amount filled in) or Cash on Delivery, plus order tracking

## Phase 2: trust & revenue

- **Real photos only:** up to 6 real photos per product, swiped sideways inside each reel. Nothing is published without a real photo,
  and there are no AI videos or generated art in the feed.
- **Verified Handmade certificates:** signed per product, with a QR code that opens a public verify page (signature + photo
  fingerprint re-checked live, GI craft tradition shown) and a no-app product page with Pay via UPI
- **Marketing kit:** Instagram post, Story/Status and a printable **stall poster with QR**, in Hindi or English, shared natively
- **Custom & bulk orders:** buyer requests (voice or text) → suggested quote (bulk discounts / custom premium) → accept → order
- **Insights agent:** festival calendar matched to the artisan's crafts, pricing vs similar items, conversion alerts, and a spoken 2-week plan
- **Personalised feed**, plus optional **Razorpay** online payments
- Sahayak gains `get_insights`, `list_requests`, `send_quote` and `make_marketing_kit`

## Quick start

1. Put your OpenAI key in **`server\.env`**: `OPENAI_API_KEY=sk-proj-...`
2. Check everything works: `.\start-shilpkosh.cmd -Check`
3. Start: double-click **`start-shilpkosh.cmd`** (or `.\start-shilpkosh.cmd -Web` for the browser version).
   It installs packages on first run, finds your Wi-Fi IP, writes `mobile\.env`, and opens the server and Expo in two windows.
4. Scan the QR code with **Expo Go** on a phone on the same Wi-Fi.

Full setup, API keys and troubleshooting: **[docs/SETUP.md](docs/SETUP.md)**
Phases, architecture and demo script: **[docs/PLAN.md](docs/PLAN.md)**

## Project map

```
server/src/
  agents/listingAgent.ts   photo + voice → bilingual listing, fair price, captions
  agents/sahayakAgent.ts   tool-calling shop assistant (9 tools)
  agents/pricing.ts        fair-price formula
  services/imageStudio.ts  studio photo compositing
  services/backgroundRemoval.ts  provider chain
  services/voice.ts        speech-to-text / text-to-speech
  routes.ts                REST API
  seed.ts                  demo artisans + products
mobile/
  app/(vendor)/            home, reels, add, sahayak, shop
  app/(buyer)/             feed (reels), explore, saved, orders, me
  app/listing/             new (60-second flow), [id] (review & publish)
  app/product, artisan, checkout, vendor/orders, profile
  components/ReelsFeed.tsx the reels experience
  components/MicButton.tsx hold-or-tap voice button
  lib/                     api client, session + i18n, voice (record / speak)
```
