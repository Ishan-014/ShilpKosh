import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { OrderCard } from '@/components/OrderCard';
import { Card, Empty, Screen, Txt } from '@/components/ui';
import { C, R, SP, shadow } from '@/constants/theme';
import { api } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Insights, Order, QuoteRequest, VendorStats } from '@/lib/types';

export default function VendorHome() {
  const { t, user, lang, setLang, pick } = useSession();
  const router = useRouter();
  const [stats, setStats] = useState<VendorStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, o, ins, req] = await Promise.all([api.myStats(), api.orders(), api.insights(false, lang), api.requests()]);
      setStats(s);
      setOrders(o);
      setInsights(ins);
      setRequests(req);
    } catch {}
  }, [lang]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const statTiles = [
    { icon: 'wallet' as const, label: t('earned'), value: formatINR(stats?.earned ?? 0), color: C.green },
    { icon: 'time' as const, label: t('pendingOrders'), value: String(stats?.pendingOrders ?? 0), color: C.primary },
    { icon: 'eye' as const, label: t('views'), value: String(stats?.views ?? 0), color: C.indigo },
    { icon: 'heart' as const, label: t('likes'), value: String(stats?.likes ?? 0), color: '#BE185D' },
  ];

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: SP.lg, gap: SP.lg, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Txt variant="small">{t('todayAtGlance')}</Txt>
            <Txt variant="h1" numberOfLines={1}>{t('namaste', { name: user?.name.split(' ')[0] ?? '' })}</Txt>
          </View>
          <Pressable onPress={() => setLang(lang === 'hi' ? 'en' : 'hi')} style={styles.langPill}>
            <Text style={{ fontWeight: '800', color: C.primary }}>{lang === 'hi' ? 'EN' : 'हि'}</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/profile')}>
            <Avatar name={user?.name ?? '?'} size={44} />
          </Pressable>
        </View>

        {!user?.upiId && (
          <Pressable onPress={() => router.push('/profile')} style={styles.upiWarn}>
            <Ionicons name="card" size={20} color="#92400E" />
            <Text style={{ flex: 1, color: '#92400E', fontWeight: '600' }}>{t('setupUpi')}</Text>
            <Ionicons name="chevron-forward" size={18} color="#92400E" />
          </Pressable>
        )}

        <View style={styles.grid}>
          {statTiles.map((s) => (
            <View key={s.label} style={styles.stat}>
              <View style={[styles.statIcon, { backgroundColor: s.color + '1A' }]}>
                <Ionicons name={s.icon} size={18} color={s.color} />
              </View>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={() => router.push('/listing/new')}>
          <LinearGradient colors={[C.primary, '#EA580C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cta}>
            <View style={styles.ctaIcon}>
              <Ionicons name="mic" size={30} color={C.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.ctaTitle}>{t('addByVoice')}</Text>
              <Text style={styles.ctaSub}>{t('addByVoiceSub')}</Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={32} color="#fff" />
          </LinearGradient>
        </Pressable>

        {requests.filter((r) => r.status === 'open').length > 0 && (
          <Pressable onPress={() => router.push('/requests')} style={styles.reqBanner}>
            <Ionicons name="construct" size={20} color={C.indigo} />
            <Text style={{ flex: 1, color: C.indigo, fontWeight: '700' }}>
              {t('requestsWaiting', { n: requests.filter((r) => r.status === 'open').length })}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={C.indigo} />
          </Pressable>
        )}

        {insights && (insights.festivals[0] || insights.tips[0]) && (
          <Card onPress={() => router.push('/insights')} style={{ gap: SP.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.sm }}>
              <Ionicons name="trending-up" size={20} color={C.green} />
              <Txt variant="h3" style={{ flex: 1 }}>{t('insights')}</Txt>
              <Ionicons name="chevron-forward" size={20} color={C.muted} />
            </View>
            {(() => {
              const f = insights.festivals.find((x) => x.matchesMe) ?? insights.festivals[0];
              return f ? (
                <View style={styles.festRow}>
                  <Text style={styles.festDays}>{t('daysLeft', { n: f.daysLeft })}</Text>
                  <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{pick(f.name)}{f.approx ? ' ≈' : ''}</Text>
                </View>
              ) : null;
            })()}
            {insights.tips.slice(0, 2).map((tip, i) => (
              <Text key={i} style={{ color: C.text, lineHeight: 20 }}>• {pick(tip.text)}</Text>
            ))}
          </Card>
        )}

        <Card onPress={() => router.push('/sahayak')} style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
          <View style={[styles.ctaIcon, { backgroundColor: C.indigoSoft }]}>
            <Ionicons name="sparkles" size={26} color={C.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="h3">{t('talkToSahayak')}</Txt>
            <Txt variant="small">{t('talkToSahayakSub')}</Txt>
          </View>
          <Ionicons name="chevron-forward" size={22} color={C.muted} />
        </Card>

        <View style={styles.sectionRow}>
          <Txt variant="h3">{t('recentOrders')}</Txt>
          {orders.length > 0 && (
            <Pressable onPress={() => router.push('/vendor/orders')}>
              <Text style={{ color: C.primary, fontWeight: '700' }}>{t('seeAll')}</Text>
            </Pressable>
          )}
        </View>
        {orders.length === 0 ? (
          <Card>
            <Empty icon="receipt-outline" text={t('noOrdersYet')} />
          </Card>
        ) : (
          orders.slice(0, 3).map((o) => (
            <OrderCard key={o.id} order={o} as="vendor" onChange={(n) => { setOrders((prev) => prev.map((x) => (x.id === n.id ? n : x))); load(); }} />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  langPill: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upiWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm,
    backgroundColor: C.accentSoft,
    borderRadius: R.md,
    padding: SP.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.md },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: C.card, borderRadius: R.lg, padding: SP.lg, gap: 6, ...shadow },
  statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 24, fontWeight: '900', color: C.text },
  statLabel: { color: C.muted, fontWeight: '600', fontSize: 13 },
  cta: { borderRadius: R.lg, padding: SP.lg, flexDirection: 'row', alignItems: 'center', gap: SP.md },
  ctaIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ctaTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  ctaSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 2 },
  reqBanner: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, backgroundColor: C.indigoSoft, borderRadius: R.md, padding: SP.md },
  festRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md, backgroundColor: C.bg, borderRadius: R.sm, padding: SP.sm },
  festDays: { color: C.primary, fontWeight: '900', fontSize: 18 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: SP.sm },
});
