export type Lang = 'hi' | 'en';
export type Role = 'vendor' | 'buyer';

/** Text stored in both supported languages. */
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
  // vendor-only
  craft?: string;
  region?: string;
  bio?: Bilingual;
  upiId?: string;
  avatarUrl?: string;
  // buyer
  wishlist: string[];
  createdAt: string;
}

export interface ProductImage {
  /** Studio-processed image (background removed). */
  url: string;
  /** Original photo as uploaded. */
  originalUrl: string;
  /** Transparent cut-out PNG, when background removal succeeded. */
  cutoutUrl?: string;
  bgRemoved: boolean;
  provider?: string;
}

export type ProductStatus = 'draft' | 'published' | 'hidden';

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
  /** Authenticity certificate (issued when first published). */
  certificateId?: string;
  /** Generated marketing posters. */
  kit?: { post: string; story: string; poster: string; lang: Lang; generatedAt: string };
  createdAt: string;
  updatedAt: string;
}

export interface Certificate {
  id: string; // e.g. SK-2026-7Q4KX2
  productId: string;
  vendorId: string;
  artisanName: string;
  craft: string;
  origin: string;
  materials: string[];
  giCraft: string | null;
  /** SHA-256 of the original product photo + vendor id. */
  fingerprint: string;
  issuedAt: string;
  /** HMAC-SHA256 over the fields above, with the server's certificate secret. */
  signature: string;
}

export type RequestType = 'custom' | 'bulk';
export type RequestStatus = 'open' | 'quoted' | 'accepted' | 'declined';

/** Custom-order / bulk (B2B, corporate gifting) quote request. */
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

export type OrderStatus = 'placed' | 'accepted' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentMethod = 'upi' | 'cod' | 'online';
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
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  address: { name: string; phone: string; line: string; city: string; pincode: string };
  note?: string;
  /** Razorpay payment link when paymentMethod is "online". */
  paymentLink?: { id: string; url: string };
  /** Set when the order came from an accepted custom/bulk quote. */
  requestId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Like {
  userId: string;
  productId: string;
}

export interface DbShape {
  users: User[];
  products: Product[];
  orders: Order[];
  likes: Like[];
  certificates: Certificate[];
  requests: QuoteRequest[];
}
