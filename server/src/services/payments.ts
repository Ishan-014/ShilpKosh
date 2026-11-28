/**
 * Optional online payments via Razorpay Payment Links (cards, UPI, netbanking, wallets).
 * Uses the REST API directly — no native SDK in the app: the app just opens the hosted link.
 * Without keys, the app keeps using direct UPI-to-artisan and Cash on Delivery.
 */
import { config } from '../config.js';
import type { Order, User } from '../types.js';

export const razorpayEnabled = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);

const auth = () => 'Basic ' + Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');

async function rzp<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: { Authorization: auth(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & T;
  if (!res.ok) throw Object.assign(new Error(`Razorpay: ${data.error?.description ?? res.status}`), { status: 502 });
  return data;
}

export async function createPaymentLink(order: Order, buyer: User | undefined, title: string) {
  const link = await rzp<{ id: string; short_url: string }>('POST', '/payment_links', {
    amount: Math.round(order.amount * 100), // paise
    currency: 'INR',
    description: `ShilpKosh: ${title}`.slice(0, 2048),
    reference_id: order.id,
    customer: { name: order.address.name, contact: order.address.phone || buyer?.phone || undefined },
    notify: { sms: false, email: false },
    reminder_enable: false,
    notes: { order_id: order.id, vendor_id: order.vendorId },
  });
  return { id: link.id, url: link.short_url };
}

export async function paymentLinkStatus(id: string): Promise<'created' | 'partially_paid' | 'paid' | 'expired' | 'cancelled'> {
  const link = await rzp<{ status: 'created' | 'partially_paid' | 'paid' | 'expired' | 'cancelled' }>('GET', `/payment_links/${id}`);
  return link.status;
}
