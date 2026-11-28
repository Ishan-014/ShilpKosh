import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openUpi, payOnline } from '@/components/OrderCard';
import { Button, Card, ErrorView, Header, Input, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Order, Product } from '@/lib/types';

export default function Checkout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, pick, user } = useSession();
  const router = useRouter();
  const [p, setP] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [line, setLine] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [note, setNote] = useState('');
  const [method, setMethod] = useState<'upi' | 'cod' | 'online'>('upi');
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [marked, setMarked] = useState(false);

  useEffect(() => {
    api.health().then((h) => setOnlineEnabled(h.razorpay)).catch(() => {});
  }, []);

  useEffect(() => {
    api
      .product(id)
      .then((prod) => {
        setP(prod);
        if (!prod.vendor?.hasUpi) setMethod('cod');
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!p) return <Screen><Loading /></Screen>;
  const amount = p.price * qty;

  const place = async () => {
    if (![name, phone, line, city, pincode].every((v) => v.trim())) return Alert.alert(t('fillAllFields'));
    setPlacing(true);
    try {
      const o = await api.createOrder({
        productId: p.id,
        quantity: qty,
        paymentMethod: method,
        address: { name: name.trim(), phone: phone.trim(), line: line.trim(), city: city.trim(), pincode: pincode.trim() },
        note: note.trim() || undefined,
      });
      setOrder(o);
      if (o.paymentMethod === 'upi') openUpi(o, t);
      if (o.paymentMethod === 'online') {
        const updated = await payOnline(o, t);
        if (updated) setOrder(updated);
      }
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setPlacing(false);
    }
  };

  if (order) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={{ padding: SP.xl, gap: SP.lg, alignItems: 'center', paddingTop: 60 }}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={54} color="#fff" />
          </View>
          <Txt variant="h1" style={{ textAlign: 'center' }}>{t('orderPlaced')}</Txt>
          <Txt variant="small" style={{ textAlign: 'center', fontSize: 15 }}>{t('orderPlacedSub')}</Txt>
          <Card style={{ alignSelf: 'stretch', gap: SP.sm }}>
            <Txt variant="h3">{pick(order.product?.title)}</Txt>
            <Txt variant="small">
              {order.quantity} × {formatINR(order.unitPrice)} · {order.paymentMethod === 'cod' ? t('payCod') : 'UPI'}
            </Txt>
            <Text style={{ fontSize: 24, fontWeight: '900', color: C.text }}>{formatINR(order.amount)}</Text>
          </Card>
          {order.paymentMethod === 'online' && (
            <View style={{ alignSelf: 'stretch', gap: SP.md }}>
              {order.paymentStatus === 'confirmed' ? (
                <Txt style={{ textAlign: 'center', color: C.green, fontWeight: '800', fontSize: 17 }}>{t('paymentConfirmed')}</Txt>
              ) : (
                <>
                  <Button
                    title={t('openPayment')}
                    icon="card"
                    size="lg"
                    onPress={async () => {
                      const updated = await payOnline(order, t);
                      if (updated) setOrder(updated);
                    }}
                  />
                  <Button
                    title={t('checkPayment')}
                    variant="secondary"
                    onPress={async () => {
                      const updated = await api.paymentStatus(order.id).catch(() => null);
                      if (updated) setOrder(updated);
                      if (updated?.paymentStatus !== 'confirmed') Alert.alert(t('notPaidYet'));
                    }}
                  />
                </>
              )}
            </View>
          )}
          {order.paymentMethod === 'upi' && order.vendor?.upiId && (
            <View style={{ alignSelf: 'stretch', gap: SP.md }}>
              <Button title={t('payNow', { amount: order.amount })} icon="flash" size="lg" onPress={() => openUpi(order, t)} />
              <Txt variant="small" style={{ textAlign: 'center' }}>UPI: {order.vendor.upiId}</Txt>
              {marked ? (
                <Txt style={{ textAlign: 'center', color: C.green, fontWeight: '700' }}>{t('paymentNoted')}</Txt>
              ) : (
                <Button
                  title={t('iHavePaid')}
                  variant="secondary"
                  onPress={async () => {
                    await api.updateOrder(order.id, { paymentStatus: 'buyer_marked_paid' }).catch(() => {});
                    setMarked(true);
                  }}
                />
              )}
            </View>
          )}
          <Button title={t('myOrders')} variant="ghost" icon="receipt-outline" onPress={() => router.replace('/orders')} style={{ alignSelf: 'stretch' }} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={t('checkout')} onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Card style={{ flexDirection: 'row', gap: SP.md, alignItems: 'center' }}>
            <Image source={{ uri: media(p.images[0]?.url) }} style={styles.thumb} contentFit="cover" />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="h3" numberOfLines={2}>{pick(p.title)}</Txt>
              <Txt variant="small">{p.vendor?.name}</Txt>
              <Text style={{ fontWeight: '800', color: C.primary, fontSize: 16 }}>{formatINR(p.price)}</Text>
            </View>
          </Card>

          <View style={styles.qtyRow}>
            <Txt variant="h3">{t('quantity')}</Txt>
            <View style={styles.stepper}>
              <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.stepBtn}>
                <Ionicons name="remove" size={20} color={C.text} />
              </Pressable>
              <Text style={{ fontSize: 18, fontWeight: '800', minWidth: 28, textAlign: 'center' }}>{qty}</Text>
              <Pressable onPress={() => setQty((q) => Math.min(p.stock, q + 1))} style={styles.stepBtn}>
                <Ionicons name="add" size={20} color={C.text} />
              </Pressable>
            </View>
          </View>

          <Txt variant="label">{t('deliveryAddress')}</Txt>
          <Input label={t('fullName')} value={name} onChangeText={setName} />
          <Input label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Input label={t('addressLine')} value={line} onChangeText={setLine} />
          <View style={{ flexDirection: 'row', gap: SP.md }}>
            <View style={{ flex: 1 }}>
              <Input label={t('city')} value={city} onChangeText={setCity} />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={t('pincode')} value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={6} />
            </View>
          </View>
          <Input label={t('note')} value={note} onChangeText={setNote} />

          <Txt variant="label">{t('paymentMethod')}</Txt>
          <PayOption
            active={method === 'upi'}
            disabled={!p.vendor?.hasUpi}
            icon="flash"
            title={t('payUpi')}
            sub={p.vendor?.hasUpi ? 'GPay · PhonePe · Paytm · BHIM' : t('upiNotAvailable')}
            onPress={() => setMethod('upi')}
          />
          {onlineEnabled && (
            <PayOption active={method === 'online'} icon="card" title={t('payOnline')} sub={t('payOnlineSub')} onPress={() => setMethod('online')} />
          )}
          <PayOption active={method === 'cod'} icon="cash" title={t('payCod')} onPress={() => setMethod('cod')} />

          <Button title={t('placeOrder', { amount: amount.toLocaleString('en-IN') })} icon="bag-check" size="lg" loading={placing} onPress={place} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function PayOption({
  active,
  disabled,
  icon,
  title,
  sub,
  onPress,
}: {
  active: boolean;
  disabled?: boolean;
  icon: 'flash' | 'cash' | 'card';
  title: string;
  sub?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.pay, active && { borderColor: C.primary, backgroundColor: C.primarySoft }, disabled && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={22} color={active ? C.primary : C.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: C.text }}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text> : null}
      </View>
      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? C.primary : C.border} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 72, height: 72, borderRadius: R.sm, backgroundColor: '#F3E8DA' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: SP.md, backgroundColor: C.card, borderRadius: R.pill, padding: 4, borderWidth: 1, borderColor: C.border },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  pay: { flexDirection: 'row', alignItems: 'center', gap: SP.md, padding: SP.lg, borderRadius: R.md, borderWidth: 2, borderColor: C.border, backgroundColor: C.card },
  successIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
});
