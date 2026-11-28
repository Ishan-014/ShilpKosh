import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, Chip, Empty, Header, Input, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Order, QuoteRequest, RequestStatus } from '@/lib/types';

const tone: Record<RequestStatus, 'amber' | 'blue' | 'green' | 'red'> = { open: 'amber', quoted: 'blue', accepted: 'green', declined: 'red' };

export default function Requests() {
  const { t, user } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<QuoteRequest[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api.requests());
    } catch {
      setItems([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const replace = (r: QuoteRequest) => setItems((prev) => prev?.map((x) => (x.id === r.id ? r : x)) ?? null);

  return (
    <Screen>
      <Header title={t('requests')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      {!items ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.md, flexGrow: 1 }}
          renderItem={({ item }) => <RequestCard r={item} asVendor={user?.role === 'vendor'} onChange={replace} />}
          ListEmptyComponent={<Empty icon="construct-outline" text={t('noRequests')} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
        />
      )}
    </Screen>
  );
}

function RequestCard({ r, asVendor, onChange }: { r: QuoteRequest; asVendor: boolean; onChange: (r: QuoteRequest) => void }) {
  const { t, pick, lang, user } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  // vendor quote form
  const [price, setPrice] = useState(r.quote ? String(r.quote.pricePerUnit) : '');
  const [days, setDays] = useState(r.quote ? String(r.quote.days) : '');
  const [message, setMessage] = useState(r.quote?.message ?? '');
  const [reason, setReason] = useState('');
  // buyer accept form
  const [accepting, setAccepting] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [line, setLine] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [method, setMethod] = useState<Order['paymentMethod']>('upi');
  const [online, setOnline] = useState(false);

  useEffect(() => {
    if (!asVendor) api.health().then((h) => setOnline(h.razorpay)).catch(() => {});
  }, [asVendor]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const suggest = () =>
    run('suggest', async () => {
      const s = await api.suggestQuote(r.id);
      setPrice(String(s.pricePerUnit));
      setDays(String(s.days));
      setMessage(s.message[lang]);
      setReason(pick(s.reason));
    });

  const sendQuote = () =>
    run('quote', async () => {
      if (!(Number(price) > 0)) throw new Error(t('pricePerUnit'));
      onChange(await api.sendQuote(r.id, { pricePerUnit: Number(price), days: Number(days) || 7, message }));
    });

  const decline = () => run('decline', async () => onChange(await api.declineRequest(r.id)));

  const accept = () =>
    run('accept', async () => {
      if (![name, phone, line, city, pincode].every((v) => v.trim())) throw new Error(t('fillAllFields'));
      const res = await api.acceptQuote(r.id, {
        address: { name: name.trim(), phone: phone.trim(), line: line.trim(), city: city.trim(), pincode: pincode.trim() },
        paymentMethod: method,
      });
      onChange(res.request);
      router.push('/orders');
    });

  const canQuote = asVendor && (r.status === 'open' || r.status === 'quoted');
  const total = (Number(price) || 0) * r.quantity;

  return (
    <Card style={{ gap: SP.md }}>
      <View style={{ flexDirection: 'row', gap: SP.md }}>
        <Image source={{ uri: media(r.product?.image) }} style={styles.thumb} contentFit="cover" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title} numberOfLines={2}>{pick(r.product?.title)}</Text>
          <Text style={styles.meta}>
            {r.type === 'bulk' ? t('bulkOrder') : t('customOrder')} · {t('pcs', { n: r.quantity })} · {asVendor ? r.buyerName : r.vendorName}
          </Text>
          <Badge label={t(`req_${r.status}`)} tone={tone[r.status]} />
        </View>
      </View>
      <View style={styles.desc}>
        <Text style={{ color: C.text, fontStyle: 'italic' }}>“{r.description}”</Text>
        {(r.budget || r.neededBy) && (
          <Text style={styles.meta}>
            {r.budget ? `${t('budget').split('(')[0].trim()}: ${formatINR(r.budget)}` : ''}
            {r.budget && r.neededBy ? ' · ' : ''}
            {r.neededBy ? `${t('neededBy').split('(')[0].trim()}: ${r.neededBy}` : ''}
          </Text>
        )}
      </View>

      {r.quote && !canQuote && (
        <View style={styles.quote}>
          <Text style={{ fontWeight: '900', fontSize: 18, color: C.text }}>
            {formatINR(r.quote.pricePerUnit)} × {r.quantity} = {formatINR(r.quote.total)}
          </Text>
          <Text style={styles.meta}>{t('readyIn', { d: r.quote.days })}</Text>
          {r.quote.message ? <Text style={{ color: C.text }}>{r.quote.message}</Text> : null}
        </View>
      )}

      {canQuote && (
        <View style={{ gap: SP.sm }}>
          <Button size="sm" variant="secondary" icon="calculator" title={t('suggestPrice')} loading={busy === 'suggest'} onPress={suggest} />
          {reason ? <Text style={[styles.meta, { color: C.green }]}>{reason}</Text> : null}
          <View style={{ flexDirection: 'row', gap: SP.md }}>
            <View style={{ flex: 1 }}>
              <Input label={t('pricePerUnit')} value={price} onChangeText={setPrice} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={t('days')} value={days} onChangeText={setDays} keyboardType="number-pad" />
            </View>
          </View>
          {total > 0 && <Text style={{ fontWeight: '800', color: C.text }}>{t('quoteTotal', { total: total.toLocaleString('en-IN') })}</Text>}
          <Input label={t('messageToBuyer')} value={message} onChangeText={setMessage} multiline />
          <View style={{ flexDirection: 'row', gap: SP.sm }}>
            <Button style={{ flex: 1 }} title={t('sendQuote')} icon="send" loading={busy === 'quote'} onPress={sendQuote} />
            {r.status === 'open' && <Button variant="danger" title={t('decline')} loading={busy === 'decline'} onPress={decline} />}
          </View>
        </View>
      )}

      {!asVendor && r.status === 'quoted' && (
        accepting ? (
          <View style={{ gap: SP.sm }}>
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
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Chip label={t('upi')} active={method === 'upi'} onPress={() => setMethod('upi')} />
              <Chip label={t('payCod')} active={method === 'cod'} onPress={() => setMethod('cod')} />
              {online && <Chip label={t('online')} active={method === 'online'} onPress={() => setMethod('online')} />}
            </View>
            <Button title={`${t('acceptQuote')} · ${formatINR(r.quote!.total)}`} icon="bag-check" loading={busy === 'accept'} onPress={accept} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: SP.sm }}>
            <Button style={{ flex: 1 }} title={t('acceptQuote')} icon="checkmark" onPress={() => setAccepting(true)} />
            <Button variant="danger" title={t('decline')} loading={busy === 'decline'} onPress={decline} />
          </View>
        )
      )}

      {r.status === 'accepted' && (
        <Button size="sm" variant="ghost" icon="receipt-outline" title={t('tabOrders')} onPress={() => router.push(asVendor ? '/vendor/orders' : '/orders')} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 60, height: 60, borderRadius: R.sm, backgroundColor: '#F3E8DA' },
  title: { fontWeight: '700', color: C.text, fontSize: 15 },
  meta: { color: C.muted, fontSize: 13 },
  desc: { backgroundColor: C.bg, borderRadius: R.sm, padding: SP.md, gap: 4 },
  quote: { backgroundColor: C.indigoSoft, borderRadius: R.sm, padding: SP.md, gap: 4 },
});
