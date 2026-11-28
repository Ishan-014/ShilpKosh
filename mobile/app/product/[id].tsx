import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Avatar';
import { PhotoCarousel } from '@/components/PhotoCarousel';
import { Button, Card, Chip, ErrorView, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP, shadow } from '@/constants/theme';
import { api } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Product } from '@/lib/types';
import { speak, stopSpeaking, useSpeaking } from '@/lib/voice';

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, pick, lang, user } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const speakingId = useSpeaking();
  const [p, setP] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const { width } = useWindowDimensions();

  useEffect(() => {
    api.product(id).then(setP).catch((e) => setError((e as Error).message));
    return () => {
      stopSpeaking();
    };
  }, [id]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!p) return <Screen><Loading /></Screen>;

  const img = p.images[0];
  const openCertificate = async () => {
    try {
      const c = await api.certificate(p.id);
      await WebBrowser.openBrowserAsync(c.verifyUrl);
    } catch {}
  };
  const speaking = speakingId === `p-${p.id}`;
  const like = async () => {
    setP({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) });
    const r = await api.like(p.id).catch(() => null);
    if (r) setP((cur) => (cur ? { ...cur, liked: r.liked, likes: r.likes } : cur));
  };
  const isMine = user?.id === p.vendorId;
  const canBuy = user?.role === 'buyer' && p.stock > 0;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.hero}>
          <PhotoCarousel images={p.images} width={width} height={width} showOriginal={showOriginal} background="#fff" dotsBottom={58} />
          <View style={[styles.topBtns, { top: insets.top + 8 }]}>
            <RoundBtn icon="arrow-back" onPress={() => router.back()} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <RoundBtn icon={p.liked ? 'heart' : 'heart-outline'} color={p.liked ? '#E11D48' : C.text} onPress={like} />
              <RoundBtn
                icon="share-social-outline"
                onPress={() => Share.share({ message: t('shareText', { title: pick(p.title), name: p.vendor?.name ?? '', price: p.price }) })}
              />
            </View>
          </View>
          {img && img.originalUrl !== img.url && (
            <View style={styles.toggle}>
              <Chip label={t('studio')} active={!showOriginal} onPress={() => setShowOriginal(false)} />
              <Chip label={t('original')} active={showOriginal} onPress={() => setShowOriginal(true)} />
            </View>
          )}
        </View>

        <View style={{ padding: SP.lg, gap: SP.lg }}>
          <View style={{ gap: 6 }}>
            <Text style={styles.craft}>{p.craft}</Text>
            <Txt variant="h1">{pick(p.title)}</Txt>
            {p.certificateId && (
              <Pressable onPress={openCertificate} style={styles.verified}>
                <Ionicons name="shield-checkmark" size={18} color={C.green} />
                <Text style={{ color: C.green, fontWeight: '800' }}>{t('verifiedHandmade')}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{p.certificateId}</Text>
                <Ionicons name="open-outline" size={14} color={C.muted} />
              </Pressable>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
              <Text style={styles.price}>{formatINR(p.price)}</Text>
              <Text style={{ color: p.stock > 0 ? C.green : C.red, fontWeight: '700' }}>
                {p.stock > 0 ? t('inStock', { n: p.stock }) : t('outOfStock')}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => (speaking ? stopSpeaking() : speak(`${pick(p.title)}. ${pick(p.description)} ${pick(p.story)}`, lang, `p-${p.id}`))}
            style={styles.listen}>
            <Ionicons name={speaking ? 'stop-circle' : 'volume-high'} size={22} color={C.indigo} />
            <Text style={{ color: C.indigo, fontWeight: '800' }}>{speaking ? t('stop') : `${t('listen')} · ${t('story')}`}</Text>
          </Pressable>

          <View style={{ gap: 6 }}>
            <Txt variant="label">{t('aboutProduct')}</Txt>
            <Txt>{pick(p.description)}</Txt>
          </View>

          {user?.role === 'buyer' && !isMine && (
            <Card onPress={() => router.push(`/request/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
              <View style={styles.reqIcon}>
                <Ionicons name="construct" size={22} color={C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{t('customOrBulk')}</Txt>
                <Txt variant="small">{t('customOrderSub')} · {t('bulkOrderSub')}</Txt>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.muted} />
            </Card>
          )}

          {p.vendor && (
            <Card onPress={() => router.push(`/artisan/${p.vendor!.id}`)} style={{ gap: SP.md }}>
              <Txt variant="label">{t('meetMaker')}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
                <Avatar name={p.vendor.name} size={52} />
                <View style={{ flex: 1 }}>
                  <Txt variant="h3">{p.vendor.name}</Txt>
                  <Txt variant="small">{[p.vendor.craft, p.vendor.region].filter(Boolean).join(' · ')}</Txt>
                </View>
                <Ionicons name="chevron-forward" size={20} color={C.muted} />
              </View>
              <Text style={styles.story}>“{pick(p.story)}”</Text>
            </Card>
          )}

          <View style={{ gap: 10 }}>
            {p.origin ? <Fact icon="location" text={t('handmadeIn', { place: p.origin })} /> : null}
            {p.hoursSpent ? <Fact icon="time" text={t('madeIn', { h: p.hoursSpent })} /> : null}
            {p.materials.length > 0 && <Fact icon="leaf" text={`${t('materials')}: ${p.materials.join(', ')}`} />}
          </View>

          {p.tags.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {p.tags.map((tag) => (
                <Chip key={tag} label={`#${tag}`} />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + SP.md }]}>
        <View>
          <Txt variant="small">{t('total')}</Txt>
          <Text style={styles.price}>{formatINR(p.price)}</Text>
        </View>
        {isMine ? (
          <Button style={{ flex: 1 }} size="lg" icon="create" title={t('edit')} onPress={() => router.push(`/listing/${p.id}`)} />
        ) : (
          <Button
            style={{ flex: 1 }}
            size="lg"
            icon="bag-handle"
            title={p.stock > 0 ? t('buyNow') : t('outOfStock')}
            disabled={!canBuy}
            onPress={() => router.push(`/checkout/${p.id}`)}
          />
        )}
      </View>
    </View>
  );
}

function RoundBtn({ icon, onPress, color = C.text }: { icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={styles.round} hitSlop={6}>
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}

function Fact({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={styles.factIcon}>
        <Ionicons name={icon} size={16} color={C.primary} />
      </View>
      <Text style={{ color: C.text, flex: 1, fontWeight: '500' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 1, backgroundColor: '#fff' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.greenSoft, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  reqIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  topBtns: { position: 'absolute', left: SP.lg, right: SP.lg, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center', ...shadow },
  toggle: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 8 },
  craft: { color: C.primary, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8, fontSize: 12 },
  price: { fontSize: 24, fontWeight: '900', color: C.text },
  listen: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.indigoSoft, padding: SP.md, borderRadius: R.md, alignSelf: 'flex-start' },
  story: { color: C.text, fontStyle: 'italic', lineHeight: 22 },
  factIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.lg,
    paddingHorizontal: SP.lg,
    paddingTop: SP.md,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
});
