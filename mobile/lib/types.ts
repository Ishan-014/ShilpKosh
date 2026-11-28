export type Lang = 'hi' | 'en';
export type Role = 'vendor' | 'buyer';
export interface Bilingual {
  en: string;
  hi: string;
}

export interface User {
  id: string;
  role: Role;
  name: string;
  phone?: string;
  language: Lang;
  craft?: string;
  region?: string;
  bio?: Bilingual;
  upiId?: string;
  avatarUrl?: string;
}

export interface ProductImage {
  url: string;
  originalUrl: string;
  cutoutUrl?: string;
  bgRemoved: boolean;
  provider?: string;
}

export const CATEGORIES = [
  'painting',
  'textile',
  'pottery',
  'jewellery',
  'woodcraft',
  'metalcraft',
  'home_decor',
  'toys',
  'bags_accessories',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];
export type ProductStatus = 'draft' | 'published' | 'hidden';

export interface VendorSummary {
  id: string;
  name: string;
  craft: string;
  region: string;
  bio: Bilingual | null;
  avatarUrl: string | null;
  hasUpi: boolean;
}

export interface Product {
  id: string;
  vendorId: string;
  status: ProductStatus;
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
  priceReasoning?: Bilingual;
  stock: number;
  images: ProductImage[];
  captions?: { instagram: string; whatsapp: string };
  transcript?: string;
  likes: number;
  views: number;
  certificateId?: string;
  kit?: { post: string; story: string; poster: string; lang: Lang; generatedAt: string };
  createdAt: string;
  vendor: VendorSummary | null;
  liked: boolean;
}

export type OrderStatus = 'placed' | 'accepted' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'buyer_marked_paid' | 'confirmed';

export interface Order {
  id: string;
  productId: string;
  vendorId: string;
  buyerId: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  status: OrderStatus;
  paymentMethod: 'upi' | 'cod' | 'online';
  paymentStatus: PaymentStatus;
  paymentLink?: { id: string; url: string };
  requestId?: string;
  address: { name: string; phone: string; line: string; city: string; pincode: string };
  note?: string;
  createdAt: string;
  product: { id: string; title: Bilingual; image: string | null; price: number } | null;
  buyerName: string;
  vendor: { id: string; name: string; upiId: string | null } | null;
}

export interface VendorStats {
  products: number;
  published: number;
  drafts: number;
  views: number;
  likes: number;
  orders: number;
  pendingOrders: number;
  revenue: number;
  earned: number;
  awaitingPayment: number;
  topProduct: Bilingual | null;
}

export interface Health {
  ok: boolean;
  ai: boolean;
  model: string;
  bgProviders: string[];
  ttsAvailable: boolean;
  razorpay: boolean;
}

export type ClientAction =
  | { type: 'open_screen'; screen: 'new_listing' | 'products' | 'orders' | 'dashboard' | 'reels' | 'profile' | 'requests' | 'insights' }
  | { type: 'open_product'; productId: string }
  | { type: 'open_kit'; productId: string }
  | { type: 'share'; text: string; productId?: string };

export interface AgentReply {
  reply: string;
  actions: ClientAction[];
  steps: { tool: string; label: Bilingual }[];
}

export interface CertificateInfo {
  certificate: {
    id: string;
    productId: string;
    artisanName: string;
    craft: string;
    origin: string;
    materials: string[];
    giCraft: string | null;
    fingerprint: string;
    issuedAt: string;
  };
  verifyUrl: string;
  productUrl: string;
  qrUrl: string;
}

export type RequestType = 'custom' | 'bulk';
export type RequestStatus = 'open' | 'quoted' | 'accepted' | 'declined';

export interface QuoteRequest {
  id: string;
  type: RequestType;
  productId: string;
  vendorId: string;
  buyerId: string;
  quantity: number;
  description: string;
  budget?: number;
  neededBy?: string;
  status: RequestStatus;
  quote?: { pricePerUnit: number; total: number; days: number; message: string; quotedAt: string };
  orderId?: string;
  createdAt: string;
  updatedAt: string;
  product: { id: string; title: Bilingual; image: string | null; price: number } | null;
  buyerName: string;
  vendorName: string;
}

export interface QuoteSuggestion {
  pricePerUnit: number;
  total: number;
  days: number;
  reason: Bilingual;
  message: Bilingual;
}

export interface Insights {
  festivals: { name: Bilingual; date: string; approx?: boolean; categories: Category[]; idea: Bilingual; daysLeft: number; matchesMe: boolean }[];
  trending: { category: Category; score: number }[];
  myProducts: {
    id: string;
    title: Bilingual;
    views: number;
    likes: number;
    orders: number;
    conversion: number;
    price: number;
    categoryMedian: number | null;
    pricePosition: 'low' | 'fair' | 'high' | 'unknown';
  }[];
  tips: { kind: string; text: Bilingual; productId?: string }[];
  advice: string | null;
}
