/**
 * Demo data so the reels feed is never empty. Product images are generated mandala-style artworks
 * (replace them by adding real products from the app). Run `npm run seed` to reset.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';
import { ROOT_DIR } from './config.js';
import { ensureCertificate } from './services/certificates.js';
import { processProductImage } from './services/imageStudio.js';
import { db, newId, now, resetDb, saveNow } from './db.js';
import { saveFile } from './lib/storage.js';
import type { Bilingual, Category, Product, User } from './types.js';

type Palette = [string, string, string, string];

function mandalaSvg(seed: number, palette: Palette, motif: 'mandala' | 'pot' | 'toy' | 'fabric' | 'lamp'): string {
  const [bg1, bg2, c1, c2] = palette;
  const S = 1080;
  const cx = S / 2;
  const cy = S / 2;
  const rings: string[] = [];
  const rand = (n: number) => {
    const x = Math.sin(seed * 9301 + n * 49297) * 233280;
    return x - Math.floor(x);
  };
  const ringCount = 5;
  for (let r = 0; r < ringCount; r++) {
    const petals = 12 + Math.floor(rand(r) * 3) * 6;
    const radius = 70 + r * 72;
    const pl = 40 + rand(r + 10) * 40;
    const color = r % 2 === 0 ? c1 : c2;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * 360;
      rings.push(
        `<ellipse cx="${cx}" cy="${cy - radius}" rx="${pl * 0.42}" ry="${pl}" fill="${color}" fill-opacity="${0.55 + rand(i + r) * 0.4}" transform="rotate(${a} ${cx} ${cy})"/>`,
      );
    }
    rings.push(`<circle cx="${cx}" cy="${cy}" r="${radius - pl * 0.2}" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="6 10"/>`);
  }
  const centre = `<circle cx="${cx}" cy="${cy}" r="58" fill="${c2}"/><circle cx="${cx}" cy="${cy}" r="30" fill="${bg1}"/>`;

  const shapes: Record<typeof motif, string> = {
    mandala: rings.join('') + centre,
    pot: `<circle cx="540" cy="540" r="420" fill="${c2}" fill-opacity="0.12"/>
      <path d="M440 300 C220 400 250 780 540 820 C830 780 860 400 640 300 Z" fill="${c1}"/>
      <rect x="400" y="270" width="280" height="50" rx="20" fill="${c2}"/>
      <path d="M360 520 Q540 580 720 520" stroke="${bg1}" stroke-width="18" fill="none"/>
      <path d="M380 620 Q540 680 700 620" stroke="${c2}" stroke-width="12" fill="none" stroke-dasharray="20 14"/>`,
    toy: `<circle cx="540" cy="360" r="150" fill="${c1}"/><circle cx="540" cy="360" r="90" fill="${c2}"/>
      <rect x="400" y="500" width="280" height="300" rx="140" fill="${c2}"/>
      <rect x="430" y="560" width="220" height="40" rx="20" fill="${c1}"/><rect x="430" y="660" width="220" height="40" rx="20" fill="${bg1}"/>
      <circle cx="500" cy="340" r="14" fill="#222"/><circle cx="580" cy="340" r="14" fill="#222"/>`,
    fabric: `${Array.from({ length: 9 }, (_, i) =>
      Array.from({ length: 9 }, (_, j) =>
        `<g transform="translate(${80 + i * 115} ${80 + j * 115})"><circle r="38" fill="none" stroke="${(i + j) % 2 ? c1 : c2}" stroke-width="6"/><circle r="12" fill="${(i + j) % 2 ? c2 : c1}"/></g>`,
      ).join(''),
    ).join('')}`,
    lamp: `<circle cx="540" cy="560" r="400" fill="${c2}" fill-opacity="0.10"/><circle cx="540" cy="470" r="150" fill="#FFD54F" fill-opacity="0.35"/>
      <path d="M340 620 Q540 860 740 620 Z" fill="${c1}"/><ellipse cx="540" cy="620" rx="200" ry="40" fill="${c2}"/>
      <path d="M540 560 Q500 470 540 380 Q580 470 540 560 Z" fill="#FFB300"/><path d="M540 545 Q520 490 540 440 Q560 490 540 545 Z" fill="#FFF3C4"/>`,
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
    <defs><radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></radialGradient></defs>
    <rect width="${S}" height="${S}" fill="url(#g)"/>
    ${shapes[motif]}
  </svg>`;
}

async function art(seed: number, palette: Palette, motif: Parameters<typeof mandalaSvg>[2]) {
  const jpg = await sharp(Buffer.from(mandalaSvg(seed, palette, motif))).jpeg({ quality: 86 }).toBuffer();
  const url = saveFile('images', jpg, 'jpg', `seed_${seed}`);
  return { url, originalUrl: url, bgRemoved: false };
}

/**
 * Real demo photos: put files in server/seed-photos/ named after the product slug,
 * e.g. `madhubani-tree-of-life-painting.jpg`, `...-2.jpg` for extra angles (see seed-photos/README.md).
 */
const PHOTO_DIR = path.join(ROOT_DIR, 'seed-photos');
export const slugOf = (title: string) => title.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function seedPhotoFiles(slug: string): string[] {
  if (!fs.existsSync(PHOTO_DIR)) return [];
  const re = new RegExp(`^${slug}(-(\\d+))?\\.(jpe?g|png|webp)$`, 'i');
  return fs
    .readdirSync(PHOTO_DIR)
    .filter((f) => re.test(f))
    .sort((a, b) => Number(re.exec(a)?.[2] ?? 1) - Number(re.exec(b)?.[2] ?? 1))
    .map((f) => path.join(PHOTO_DIR, f));
}

interface SeedProduct {
  title: Bilingual;
  description: Bilingual;
  story: Bilingual;
  category: Category;
  craft: string;
  tags: string[];
  materials: string[];
  price: number;
  hours: number;
  materialsCost: number;
  palette: Palette;
  motif: Parameters<typeof mandalaSvg>[2];
  likes: number;
  views: number;
}

const vendors: Array<Omit<User, 'id' | 'createdAt' | 'wishlist'> & { products: SeedProduct[] }> = [
  {
    role: 'vendor',
    name: 'सुनीता देवी',
    language: 'hi',
    craft: 'Madhubani painting',
    region: 'Darbhanga, Bihar',
    bio: {
      en: 'I have been painting Madhubani art for 20 years, the way my mother taught me, using natural colours.',
      hi: 'मैं 20 साल से मधुबनी चित्रकला कर रही हूँ, जैसे मेरी माँ ने सिखाया, प्राकृतिक रंगों से।',
    },
    products: [
      {
        title: { en: 'Madhubani Tree of Life Painting', hi: 'मधुबनी जीवन वृक्ष चित्र' },
        description: {
          en: 'Hand-painted on handmade paper with natural pigments. 12×16 inches, ready to frame.',
          hi: 'हाथ से बने कागज़ पर प्राकृतिक रंगों से हाथ से बनाया गया। 12×16 इंच, फ्रेम के लिए तैयार।',
        },
        story: {
          en: 'In Mithila, the Tree of Life is painted at weddings as a blessing. I used turmeric yellow and indigo blue made at home — it took me five days.',
          hi: 'मिथिला में शादी में आशीर्वाद के रूप में जीवन वृक्ष बनाया जाता है। मैंने घर पर बने हल्दी और नील के रंग इस्तेमाल किए — पाँच दिन लगे।',
        },
        category: 'painting',
        craft: 'Madhubani painting',
        tags: ['madhubani', 'mithila art', 'wall art', 'natural colours', 'bihar'],
        materials: ['handmade paper', 'natural pigments', 'bamboo brush'],
        price: 2499,
        hours: 30,
        materialsCost: 250,
        palette: ['#FFF4D6', '#F6C453', '#C0392B', '#1F4E79'],
        motif: 'mandala',
        likes: 42,
        views: 318,
      },
      {
        title: { en: 'Madhubani Fish Pair Coasters (Set of 4)', hi: 'मधुबनी मछली जोड़ी कोस्टर (4 का सेट)' },
        description: {
          en: 'Wooden coasters hand-painted with the auspicious fish motif, varnished for daily use.',
          hi: 'शुभ मछली के चित्र वाले लकड़ी के कोस्टर, रोज़ इस्तेमाल के लिए वार्निश किए हुए।',
        },
        story: {
          en: 'The fish is a symbol of good luck in Mithila homes. My daughter and I paint these together in the evenings.',
          hi: 'मिथिला के घरों में मछली सौभाग्य का प्रतीक है। मैं और मेरी बेटी शाम को साथ बैठकर ये बनाते हैं।',
        },
        category: 'home_decor',
        craft: 'Madhubani painting',
        tags: ['coasters', 'madhubani', 'gift', 'home decor'],
        materials: ['mango wood', 'acrylic', 'varnish'],
        price: 699,
        hours: 6,
        materialsCost: 160,
        palette: ['#E8F6F3', '#76D7C4', '#E67E22', '#943126'],
        motif: 'mandala',
        likes: 18,
        views: 140,
      },
    ],
  },
  {
    role: 'vendor',
    name: 'Ramesh Kumar',
    language: 'en',
    craft: 'Channapatna toys',
    region: 'Channapatna, Karnataka',
    bio: {
      en: 'Third-generation toy maker. Our lacquered wooden toys use only vegetable dyes — safe for children.',
      hi: 'तीसरी पीढ़ी का खिलौना कारीगर। हमारे लाख वाले लकड़ी के खिलौनों में सिर्फ़ वनस्पति रंग हैं — बच्चों के लिए सुरक्षित।',
    },
    products: [
      {
        title: { en: 'Channapatna Wooden Doll Set', hi: 'चन्नपटना लकड़ी की गुड़िया सेट' },
        description: {
          en: 'Set of 3 stacking dolls turned on a lathe and coloured with natural lacquer. Child-safe.',
          hi: 'खराद पर बनी 3 गुड़ियों का सेट, प्राकृतिक लाख के रंगों से। बच्चों के लिए सुरक्षित।',
        },
        story: {
          en: 'Channapatna is called the toy town of Karnataka. My grandfather turned ivory-wood on the same lathe I use today.',
          hi: 'चन्नपटना को कर्नाटक का खिलौना शहर कहते हैं। जिस खराद पर मैं आज काम करता हूँ, उसी पर मेरे दादाजी काम करते थे।',
        },
        category: 'toys',
        craft: 'Channapatna toys',
        tags: ['wooden toys', 'channapatna', 'kids', 'eco friendly', 'gi tag'],
        materials: ['hale wood', 'lac', 'vegetable dyes'],
        price: 899,
        hours: 8,
        materialsCost: 180,
        palette: ['#FDEDEC', '#F5B7B1', '#E74C3C', '#F1C40F'],
        motif: 'toy',
        likes: 64,
        views: 502,
      },
      {
        title: { en: 'Lacquered Spinning Top Trio', hi: 'लाख वाले लट्टू (3 का सेट)' },
        description: {
          en: 'Classic Indian lattu tops in bright natural lacquer colours. Perfect return gift.',
          hi: 'चमकीले प्राकृतिक रंगों वाले पारंपरिक लट्टू। रिटर्न गिफ्ट के लिए बढ़िया।',
        },
        story: {
          en: 'Every child in our town grows up spinning these. I make them the old way, polished with screw-pine leaf.',
          hi: 'हमारे शहर का हर बच्चा ये लट्टू घुमाकर बड़ा होता है। मैं इन्हें पुराने तरीके से केवड़े के पत्ते से चमकाता हूँ।',
        },
        category: 'toys',
        craft: 'Channapatna toys',
        tags: ['lattu', 'spinning top', 'return gift', 'wooden toys'],
        materials: ['hale wood', 'lac'],
        price: 349,
        hours: 3,
        materialsCost: 60,
        palette: ['#EAF2F8', '#AED6F1', '#2E86C1', '#28B463'],
        motif: 'toy',
        likes: 23,
        views: 211,
      },
    ],
  },
  {
    role: 'vendor',
    name: 'फ़ातिमा बेगम',
    language: 'hi',
    craft: 'Chikankari embroidery',
    region: 'Lucknow, Uttar Pradesh',
    bio: {
      en: 'I lead a group of 12 women who do Chikankari hand embroidery from our homes in old Lucknow.',
      hi: 'मैं पुराने लखनऊ में 12 महिलाओं के समूह के साथ घर से चिकनकारी कढ़ाई करती हूँ।',
    },
    products: [
      {
        title: { en: 'Hand-embroidered Chikankari Dupatta', hi: 'हाथ की चिकनकारी कढ़ाई वाला दुपट्टा' },
        description: {
          en: 'Soft mulmul cotton dupatta with fine white shadow-work (bakhiya) embroidery. 2.25 m.',
          hi: 'मुलायम मलमल का दुपट्टा, बारीक सफ़ेद बखिया कढ़ाई के साथ। 2.25 मीटर।',
        },
        story: {
          en: 'Chikankari came to Lucknow from the Mughal courts. One dupatta passes through four pairs of hands over three weeks.',
          hi: 'चिकनकारी मुग़ल दरबार से लखनऊ आई। एक दुपट्टा तीन हफ़्ते में चार जोड़ी हाथों से होकर गुज़रता है।',
        },
        category: 'textile',
        craft: 'Chikankari embroidery',
        tags: ['chikankari', 'dupatta', 'lucknow', 'hand embroidery', 'cotton'],
        materials: ['mulmul cotton', 'cotton thread'],
        price: 3299,
        hours: 60,
        materialsCost: 450,
        palette: ['#FDFEFE', '#D6EAF8', '#5DADE2', '#F8F9F9'],
        motif: 'fabric',
        likes: 88,
        views: 760,
      },
      {
        title: { en: 'Chikankari Cushion Covers (Pair)', hi: 'चिकनकारी कुशन कवर (जोड़ी)' },
        description: {
          en: '16×16 inch cotton cushion covers with floral jaali embroidery. Zip closure.',
          hi: '16×16 इंच सूती कुशन कवर, फूलों वाली जाली कढ़ाई के साथ। ज़िप वाला।',
        },
        story: {
          en: 'These covers were embroidered by Shabana and Rukhsana from our group — the jaali stitch is the hardest to master.',
          hi: 'ये कवर हमारे समूह की शबाना और रुख़साना ने काढ़े हैं — जाली टाँका सबसे मुश्किल होता है।',
        },
        category: 'home_decor',
        craft: 'Chikankari embroidery',
        tags: ['cushion cover', 'chikankari', 'home decor', 'gift'],
        materials: ['cotton', 'cotton thread'],
        price: 1499,
        hours: 20,
        materialsCost: 220,
        palette: ['#FEF9E7', '#F9E79F', '#AF601A', '#FDFEFE'],
        motif: 'fabric',
        likes: 31,
        views: 264,
      },
    ],
  },
  {
    role: 'vendor',
    name: 'गोविंद प्रजापति',
    language: 'hi',
    craft: 'Terracotta pottery',
    region: 'Gorakhpur, Uttar Pradesh',
    bio: {
      en: 'We are a family of potters from Aurangabad village near Gorakhpur, known for terracotta horses and diyas.',
      hi: 'हम गोरखपुर के पास औरंगाबाद गाँव के कुम्हार परिवार हैं, टेराकोटा घोड़ों और दीयों के लिए मशहूर।',
    },
    products: [
      {
        title: { en: 'Gorakhpur Terracotta Water Pot', hi: 'गोरखपुर टेराकोटा पानी का मटका' },
        description: {
          en: 'Hand-thrown clay pot that keeps water naturally cool. Holds 5 litres. Comes with lid.',
          hi: 'चाक पर बना मिट्टी का मटका जो पानी को प्राकृतिक रूप से ठंडा रखता है। 5 लीटर, ढक्कन के साथ।',
        },
        story: {
          en: 'Our clay comes from the village pond and is fired in a wood kiln. Gorakhpur terracotta carries a GI tag.',
          hi: 'हमारी मिट्टी गाँव के तालाब से आती है और लकड़ी की भट्टी में पकती है। गोरखपुर टेराकोटा को GI टैग मिला है।',
        },
        category: 'pottery',
        craft: 'Terracotta pottery',
        tags: ['terracotta', 'matka', 'clay pot', 'eco friendly', 'gi tag'],
        materials: ['river clay'],
        price: 599,
        hours: 5,
        materialsCost: 60,
        palette: ['#FBEEE6', '#EDBB99', '#BA4A00', '#6E2C00'],
        motif: 'pot',
        likes: 27,
        views: 233,
      },
      {
        title: { en: 'Hand-painted Diya Set (12)', hi: 'हाथ से रंगे दीयों का सेट (12)' },
        description: {
          en: 'Twelve terracotta diyas painted in festive colours. Reusable, food-safe base.',
          hi: 'त्योहारी रंगों में रंगे बारह मिट्टी के दीये। दोबारा इस्तेमाल लायक।',
        },
        story: {
          en: 'Before Diwali our whole family makes diyas for weeks. Buying these lights two homes — yours and ours.',
          hi: 'दिवाली से पहले हमारा पूरा परिवार हफ़्तों दीये बनाता है। ये खरीदकर आप दो घर रोशन करते हैं — आपका और हमारा।',
        },
        category: 'home_decor',
        craft: 'Terracotta pottery',
        tags: ['diya', 'diwali', 'terracotta', 'festive', 'gift'],
        materials: ['clay', 'natural paint'],
        price: 399,
        hours: 4,
        materialsCost: 70,
        palette: ['#FEF5E7', '#F8C471', '#D35400', '#7B241C'],
        motif: 'lamp',
        likes: 55,
        views: 410,
      },
    ],
  },
  {
    role: 'vendor',
    name: 'मंगल राम',
    language: 'hi',
    craft: 'Dhokra metal casting',
    region: 'Kondagaon, Chhattisgarh',
    bio: {
      en: 'I practise Dhokra, a 4,000-year-old lost-wax metal casting tradition of the Bastar tribes.',
      hi: 'मैं ढोकरा कला करता हूँ — बस्तर के आदिवासियों की 4000 साल पुरानी मोम ढलाई की कला।',
    },
    products: [
      {
        title: { en: 'Dhokra Brass Elephant', hi: 'ढोकरा पीतल का हाथी' },
        description: {
          en: 'Lost-wax cast brass elephant with traditional wire-thread texture. 6 inches tall.',
          hi: 'मोम ढलाई से बना पीतल का हाथी, पारंपरिक धागे जैसी बनावट के साथ। 6 इंच ऊँचा।',
        },
        story: {
          en: 'Each piece is made from a unique wax model that melts away during casting — no two elephants are ever the same.',
          hi: 'हर मूर्ति एक अलग मोम के साँचे से बनती है जो ढलाई में पिघल जाता है — इसलिए कोई दो हाथी एक जैसे नहीं होते।',
        },
        category: 'metalcraft',
        craft: 'Dhokra metal casting',
        tags: ['dhokra', 'brass', 'tribal art', 'bastar', 'decor'],
        materials: ['brass', 'beeswax', 'clay'],
        price: 1899,
        hours: 16,
        materialsCost: 520,
        palette: ['#FDF2E9', '#E59866', '#B9770E', '#5D4037'],
        motif: 'mandala',
        likes: 49,
        views: 377,
      },
    ],
  },
];

export async function seed() {
  resetDb();
  let n = 1;
  let real = 0;
  const missing: string[] = [];
  for (const v of vendors) {
    const { products, ...profile } = v;
    const user: User = { ...profile, id: newId('ven'), wishlist: [], createdAt: now() };
    db.users.push(user);
    for (const sp of products) {
      const createdAt = new Date(Date.now() - n * 7 * 3.6e6).toISOString();
      const slug = slugOf(sp.title.en);
      const photos = seedPhotoFiles(slug);
      const images = [];
      for (const file of photos) images.push(await processProductImage(fs.readFileSync(file)));
      if (images.length) real++;
      else {
        missing.push(`${slug}.jpg`);
        images.push(await art(n, sp.palette, sp.motif)); // placeholder until a real photo is added
      }
      const product: Product = {
        id: newId('prd'),
        vendorId: user.id,
        status: 'published',
        title: sp.title,
        description: sp.description,
        story: sp.story,
        category: sp.category,
        craft: sp.craft,
        tags: sp.tags,
        materials: sp.materials,
        origin: user.region ?? '',
        price: sp.price,
        materialsCost: sp.materialsCost,
        hoursSpent: sp.hours,
        stock: 5,
        images,
        likes: sp.likes,
        views: sp.views,
        createdAt,
        updatedAt: createdAt,
      };
      db.products.push(product);
      ensureCertificate(product);
      n++;
    }
  }
  saveNow();
  console.log(`[seed] ${db.users.length} artisans, ${db.products.length} products (${real} with real photos)`);
  if (missing.length) {
    console.log(`[seed] Add real photos to server/seed-photos/ to replace placeholders:\n         ${missing.join('\n         ')}`);
  }
}

export async function seedIfEmpty() {
  if (db.products.length === 0 && db.users.length === 0) await seed();
}

// `npm run seed`
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await seed();
}
