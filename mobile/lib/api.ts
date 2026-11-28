import { Platform } from 'react-native';
import type {
  AgentReply,
  CertificateInfo,
  Insights,
  QuoteRequest,
  QuoteSuggestion,
  Health,
  Lang,
  Order,
  Product,
  ProductImage,
  User,
  VendorStats,
  VendorSummary,
} from './types';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

let currentUserId: string | null = null;
export const setApiUser = (id: string | null) => {
  currentUserId = id;
};

/** Server returns relative `/uploads/...` URLs; make them absolute for <Image>. */
export function media(url?: string | null): string | undefined {
  if (!url) return undefined;
  return /^https?:/.test(url) ? url : `${API_URL}${url}`;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (currentUserId) headers['x-user-id'] = currentUserId;
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, `Cannot reach the ShilpKosh server at ${API_URL}. Is it running and on the same Wi-Fi?`);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || `Request failed (${res.status})`);
  return data as T;
}

const get = <T>(p: string) => request<T>(p);
const send = <T,>(method: string, p: string, body?: unknown) =>
  request<T>(p, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Builds a multipart file field that works on native (uri object) and web (Blob). */
async function fileField(form: FormData, field: string, uri: string, name: string, type: string) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append(field, blob, name);
  } else {
    form.append(field, { uri, name, type } as unknown as Blob);
  }
}

function audioMeta(uri: string) {
  const ext = (uri.split('?')[0].split('.').pop() || 'm4a').toLowerCase();
  const safe = ['m4a', 'mp3', 'wav', 'webm', 'mp4', 'aac', 'caf', '3gp', 'ogg'].includes(ext) ? ext : 'm4a';
  const type = safe === 'webm' ? 'audio/webm' : safe === 'wav' ? 'audio/wav' : safe === 'mp3' ? 'audio/mpeg' : 'audio/m4a';
  return { name: `speech.${safe === 'caf' ? 'm4a' : safe}`, type };
}

export const api = {
  health: () => get<Health>('/health'),

  // users
  createUser: (body: Partial<User> & { role: User['role']; name: string }) => send<User>('POST', '/users', body),
  me: () => get<User>('/users/me'),
  updateMe: (body: Partial<User>) => send<User>('PATCH', '/users/me', body),
  async voiceProfile(uri: string, language: Lang) {
    const form = new FormData();
    const m = audioMeta(uri);
    await fileField(form, 'audio', uri, m.name, m.type);
    form.append('language', language);
    return request<{ transcript: string; profile: { name: string; craft: string; region: string; bio: User['bio'] } }>(
      '/onboarding/voice',
      { method: 'POST', body: form },
    );
  },

  // catalogue
  feed: (category?: string) => get<Product[]>(`/feed${category ? `?category=${category}` : ''}`),
  products: (q: { q?: string; category?: string; vendorId?: string; mine?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (q.q) params.set('q', q.q);
    if (q.category) params.set('category', q.category);
    if (q.vendorId) params.set('vendorId', q.vendorId);
    if (q.mine) params.set('mine', '1');
    return get<Product[]>(`/products?${params.toString()}`);
  },
  product: (id: string) => get<Product>(`/products/${id}`),
  view: (id: string) => send<{ views: number }>('POST', `/products/${id}/view`),
  like: (id: string) => send<{ liked: boolean; likes: number }>('POST', `/products/${id}/like`),
  wishlist: () => get<Product[]>('/wishlist'),
  async addImage(productId: string, uri: string) {
    const form = new FormData();
    await fileField(form, 'image', uri, 'photo.jpg', 'image/jpeg');
    return request<Product>(`/products/${productId}/images`, { method: 'POST', body: form });
  },
  certificate: (id: string) => get<CertificateInfo>(`/products/${id}/certificate`),
  makeKit: (id: string, language: Lang) =>
    send<{ kit: NonNullable<Product['kit']>; productUrl: string }>('POST', `/products/${id}/kit`, { language }),
  insights: (ai: boolean, lang: Lang) => get<Insights>(`/vendors/me/insights?ai=${ai ? 1 : 0}&lang=${lang}`),
  updateProduct: (id: string, body: Partial<Product>) => send<Product>('PATCH', `/products/${id}`, body),
  deleteProduct: (id: string) => send<{ ok: true }>('DELETE', `/products/${id}`),
  vendor: (id: string) =>
    get<{ vendor: VendorSummary; stats: { products: number; likes: number }; products: Product[] }>(`/vendors/${id}`),
  myStats: (period = 'all') => get<VendorStats>(`/vendors/me/stats?period=${period}`),

  // AI
  async processImage(uri: string) {
    const form = new FormData();
    await fileField(form, 'image', uri, 'photo.jpg', 'image/jpeg');
    return request<ProductImage>('/images/process', { method: 'POST', body: form });
  },
  async transcribe(uri: string, language: Lang) {
    const form = new FormData();
    const m = audioMeta(uri);
    await fileField(form, 'audio', uri, m.name, m.type);
    form.append('language', language);
    return request<{ text: string }>('/voice/transcribe', { method: 'POST', body: form });
  },
  speak: (text: string, language: Lang) => send<{ url: string }>('POST', '/voice/speak', { text, language }),
  generateListing: (body: { images: ProductImage[]; transcript: string; note?: string }) =>
    send<{ product: Product; photoTips: { en: string; hi: string } | null }>('POST', '/listing/generate', body),
  agent: (messages: { role: 'user' | 'assistant'; content: string }[], language: Lang) =>
    send<AgentReply>('POST', '/agent/chat', { messages, language }),

  // orders
  createOrder: (body: {
    productId: string;
    quantity: number;
    paymentMethod: 'upi' | 'cod' | 'online';
    address: Order['address'];
    note?: string;
  }) => send<Order>('POST', '/orders', body),
  orders: () => get<Order[]>('/orders'),
  updateOrder: (id: string, body: Partial<Pick<Order, 'status' | 'paymentStatus'>>) =>
    send<Order>('PATCH', `/orders/${id}`, body),
  payOnline: (id: string) => send<{ url: string }>('POST', `/orders/${id}/pay-online`),
  paymentStatus: (id: string) => get<Order>(`/orders/${id}/payment-status`),

  // custom / bulk requests
  createRequest: (body: { productId: string; type: 'custom' | 'bulk'; quantity: number; description: string; budget?: number; neededBy?: string }) =>
    send<QuoteRequest>('POST', '/requests', body),
  requests: () => get<QuoteRequest[]>('/requests'),
  suggestQuote: (id: string) => get<QuoteSuggestion>(`/requests/${id}/suggest`),
  sendQuote: (id: string, body: { pricePerUnit: number; days: number; message: string }) =>
    send<QuoteRequest>('POST', `/requests/${id}/quote`, body),
  declineRequest: (id: string) => send<QuoteRequest>('POST', `/requests/${id}/decline`),
  acceptQuote: (id: string, body: { address: Order['address']; paymentMethod: Order['paymentMethod'] }) =>
    send<{ request: QuoteRequest; order: Order }>('POST', `/requests/${id}/accept`, body),
};
