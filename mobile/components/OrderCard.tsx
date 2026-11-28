import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Order, OrderStatus, PaymentStatus } from '@/lib/types';
import { Badge, Button, Card } from './ui';

const statusTone: Record<OrderStatus, 'blue' | 'amber' | 'green' | 'red' | 'neutral'> = {
  placed: 'amber',
  accepted: 'blue',
  shipped: 'blue',
  delivered: 'green',
  cancelled: 'red',
};
const payTone: Record<PaymentStatus, 'amber' | 'blue' | 'green'> = {
  pending: 'amber',
  buyer_marked_paid: 'blue',
  confirmed: 'green',
};

export function upiLink(o: Pick<Order, 'amount' | 'id'> & { vendor: Order['vendor'] }) {
  if (!o.vendor?.upiId) return null;
  const q = new URLSearchParams({
    pa: o.vendor.upiId,
    pn: o.vendor.name,
    am: String(o.amount),
    cu: 'INR',
    tn: `ShilpKosh order ${o.id.slice(-6)}`,
  });
  return `upi://pay?${q.toString()}`;
}

export async function openUpi(o: Order, t: ReturnType<typeof useSession>['t']) {
  const url = upiLink(o);
  if (!url) return;
  try {
    if (Platform.OS === 'web') throw new Error('web');
    await Linking.openURL(url);
  } catch {
    Alert.alert('UPI', t('noUpiApp', { upi: o.vendor?.upiId ?? '' }));
  }
}

/** Razorpay: open the hosted payment page, then ask the server whether it was paid. */
export async function payOnline(o: Order, t: ReturnType<typeof useSession>['t']): Promise<Order | null> {
  try {
    const { url } = await api.payOnline(o.id);
    await WebBrowser.openBrowserAsync(url);
    const updated = await api.paymentStatus(o.id);
    if (updated.paymentStatus === 'confirmed') Alert.alert('✓', t('paymentConfirmed'));
    return updated;
  } catch (e) {
    Alert.alert(t('somethingWrong'), (e as Error).message);
    return null;
  }
}

export function OrderCard({ order, as, onChange }: { order: Order; as: 'vendor' | 'buyer'; onChange: (o: Order) => void }) {
  const { t, pick } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const o = order;

  const update = async (key: string, body: Parameters<typeof api.updateOrder>[1]) => {
    setBusy(key);
    try {
      onChange(await api.updateOrder(o.id, body));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const vendorActions = () => {
    if (o.status === 'cancelled' || (o.status === 'delivered' && o.paymentStatus === 'confirmed')) return null;
    return (
      <View style={styles.actions}>
        {o.status === 'placed' && (
          <Button size="sm" title={t('accept')} icon="checkmark" loading={busy === 'a'} onPress={() => update('a', { status: 'accepted' })} />
        )}
        {o.status === 'accepted' && (
          <Button size="sm" title={t('markShipped')} icon="cube-outline" loading={busy === 's'} onPress={() => update('s', { status: 'shipped' })} />
        )}
        {o.status === 'shipped' && (
          <Button size="sm" title={t('markDelivered')} icon="home-outline" loading={busy === 'd'} onPress={() => update('d', { status: 'delivered' })} />
        )}
        {o.paymentStatus !== 'confirmed' && (
          <Button
            size="sm"
            variant="secondary"
            title={t('confirmPayment')}
            icon="cash-outline"
            loading={busy === 'p'}
            onPress={() => update('p', { paymentStatus: 'confirmed' })}
          />
        )}
        {o.status === 'placed' && (
          <Button size="sm" variant="danger" title={t('cancelOrder')} loading={busy === 'c'} onPress={() => update('c', { status: 'cancelled' })} />
        )}
      </View>
    );
  };

  const buyerActions = () => {
    if (o.status === 'cancelled') return null;
    const showPay = o.paymentMethod === 'upi' && o.paymentStatus === 'pending' && o.vendor?.upiId;
    const showOnline = o.paymentMethod === 'online' && o.paymentStatus !== 'confirmed';
    if (!showPay && !showOnline && o.status !== 'placed') return null;
    return (
      <View style={styles.actions}>
        {showOnline && (
          <>
            <Button
              size="sm"
              title={t('openPayment')}
              icon="card"
              loading={busy === 'online'}
              onPress={async () => {
                setBusy('online');
                const updated = await payOnline(o, t);
                if (updated) onChange(updated);
                setBusy(null);
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              title={t('checkPayment')}
              loading={busy === 'check'}
              onPress={async () => {
                setBusy('check');
                try {
                  const updated = await api.paymentStatus(o.id);
                  onChange(updated);
                  if (updated.paymentStatus !== 'confirmed') Alert.alert(t('notPaidYet'));
                } catch (e) {
                  Alert.alert(t('somethingWrong'), (e as Error).message);
                } finally {
                  setBusy(null);
                }
              }}
            />
          </>
        )}
        {showPay && (
          <>
            <Button size="sm" title={t('payNow', { amount: o.amount })} icon="flash" onPress={() => openUpi(o, t)} />
            <Button
              size="sm"
              variant="secondary"
              title={t('iHavePaid')}
              loading={busy === 'paid'}
              onPress={() => update('paid', { paymentStatus: 'buyer_marked_paid' })}
            />
          </>
        )}
        {o.status === 'placed' && (
          <Button size="sm" variant="danger" title={t('cancelOrder')} loading={busy === 'c'} onPress={() => update('c', { status: 'cancelled' })} />
        )}
      </View>
    );
  };

  return (
    <Card style={{ gap: SP.md }}>
      <View style={{ flexDirection: 'row', gap: SP.md }}>
        <Image source={{ uri: media(o.product?.image) }} style={styles.img} contentFit="cover" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title} numberOfLines={2}>{pick(o.product?.title)}</Text>
          <Text style={styles.meta}>
            {o.quantity} × {formatINR(o.unitPrice)} · {o.paymentMethod === 'cod' ? t('cod') : o.paymentMethod === 'online' ? t('online') : t('upi')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={t(`status_${o.status}`)} tone={statusTone[o.status]} />
            <Badge label={t(`pay_${o.paymentStatus}`)} tone={payTone[o.paymentStatus]} />
          </View>
        </View>
        <Text style={styles.amount}>{formatINR(o.amount)}</Text>
      </View>
      {as === 'vendor' && (
        <View style={styles.addr}>
          <Text style={{ fontWeight: '700', color: C.text }}>
            {o.address.name} · {o.address.phone}
          </Text>
          <Text style={styles.meta}>
            {o.address.line}, {o.address.city} – {o.address.pincode}
          </Text>
          {o.note ? <Text style={[styles.meta, { fontStyle: 'italic' }]}>“{o.note}”</Text> : null}
        </View>
      )}
      {as === 'vendor' ? vendorActions() : buyerActions()}
    </Card>
  );
}

const styles = StyleSheet.create({
  img: { width: 64, height: 64, borderRadius: R.sm, backgroundColor: '#F3E8DA' },
  title: { fontWeight: '700', color: C.text, fontSize: 15 },
  meta: { color: C.muted, fontSize: 13 },
  amount: { fontWeight: '800', color: C.text, fontSize: 16 },
  addr: { backgroundColor: C.bg, borderRadius: R.sm, padding: SP.md, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
