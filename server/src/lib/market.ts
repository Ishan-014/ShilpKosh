/** Shared marketplace queries used by routes and by the Sahayak agent's tools. */
import { db } from '../db.js';
import type { Order, Product, User } from '../types.js';

export function publicVendor(u: User | undefined) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    craft: u.craft ?? '',
    region: u.region ?? '',
    bio: u.bio ?? null,
    avatarUrl: u.avatarUrl ?? null,
    hasUpi: Boolean(u.upiId),
  };
}

export function productView(p: Product, viewerId?: string) {
  return {
    ...p,
    vendor: publicVendor(db.users.find((u) => u.id === p.vendorId)),
    liked: viewerId ? db.likes.some((l) => l.userId === viewerId && l.productId === p.id) : false,
  };
}

export function orderView(o: Order) {
  const p = db.products.find((x) => x.id === o.productId);
  const buyer = db.users.find((u) => u.id === o.buyerId);
  const vendor = db.users.find((u) => u.id === o.vendorId);
  return {
    ...o,
    product: p ? { id: p.id, title: p.title, image: p.images[0]?.url ?? null, price: p.price } : null,
    buyerName: buyer?.name ?? o.address.name,
    vendor: vendor ? { id: vendor.id, name: vendor.name, upiId: vendor.upiId ?? null } : null,
  };
}

export type Period = 'today' | 'week' | 'month' | 'all';
const periodStart = (p: Period) => {
  const d = new Date();
  if (p === 'today') d.setHours(0, 0, 0, 0);
  else if (p === 'week') d.setDate(d.getDate() - 7);
  else if (p === 'month') d.setMonth(d.getMonth() - 1);
  else return 0;
  return d.getTime();
};

export function vendorStats(vendorId: string, period: Period = 'all') {
  const from = periodStart(period);
  const products = db.products.filter((p) => p.vendorId === vendorId);
  const orders = db.orders.filter((o) => o.vendorId === vendorId && new Date(o.createdAt).getTime() >= from);
  const live = orders.filter((o) => o.status !== 'cancelled');
  const earned = live.filter((o) => o.paymentStatus === 'confirmed' || o.status === 'delivered');
  return {
    period,
    products: products.length,
    published: products.filter((p) => p.status === 'published').length,
    drafts: products.filter((p) => p.status === 'draft').length,
    views: products.reduce((s, p) => s + p.views, 0),
    likes: products.reduce((s, p) => s + p.likes, 0),
    orders: live.length,
    pendingOrders: live.filter((o) => o.status === 'placed' || o.status === 'accepted').length,
    revenue: live.reduce((s, o) => s + o.amount, 0),
    earned: earned.reduce((s, o) => s + o.amount, 0),
    awaitingPayment: live.filter((o) => o.paymentStatus !== 'confirmed').reduce((s, o) => s + o.amount, 0),
    topProduct:
      [...products].sort((a, b) => b.views + b.likes * 5 - (a.views + a.likes * 5))[0]?.title ?? null,
  };
}
