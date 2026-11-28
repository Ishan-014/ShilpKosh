import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import { CATEGORIES, type Product } from '@/lib/types';
import { speak, stopSpeaking, useSpeaking } from '@/lib/voice';
import { Avatar } from './Avatar';
import { PhotoCarousel } from './PhotoCarousel';
import { ErrorView } from './ui';

type ViewToken<T> = { item: T; index?: number | null; isViewable: boolean };

const seen = new Set<string>();

export function ReelsFeed({ mode }: { mode: 'buyer' | 'vendor' }) {
  const { t } = useSession();
  // `?focus=<productId>` (e.g. right after publishing) shows that product first.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('all');
  const [active, setActive] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [focused, setFocused] = useState(true);
  const listRef = useRef<FlatList<Product>>(null);

  const load = useCallback(async (cat = category) => {
    try {
      setError(null);
      const data = await api.feed(cat);
      const i = focus ? data.findIndex((p) => p.id === focus) : -1;
      if (i > 0) data.unshift(...data.splice(i, 1));
      setItems(data);
      setActive(0);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [category, focus]);

  useEffect(() => {
    load(category);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, focus]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        stopSpeaking();
      };
    }, []),
  );

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<Product>[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) {
      setActive(first.index);
      const p = first.item;
      if (p && !seen.has(p.id)) {
        seen.add(p.id);
        api.view(p.id).catch(() => {});
      }
    }
  }).current;

  const updateItem = (id: string, patch: Partial<Product>) =>
    setItems((prev) => prev?.map((p) => (p.id === id ? { ...p, ...patch } : p)) ?? prev);

  const onLike = async (p: Product) => {
    updateItem(p.id, { liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) });
    try {
      const r = await api.like(p.id);
      updateItem(p.id, { liked: r.liked, likes: r.likes });
    } catch {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.black }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {error ? (
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <ErrorView message={error} onRetry={() => load()} retryLabel={t('retry')} />
        </View>
      ) : !items || height === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.white} size="large" />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="images-outline" size={48} color="#666" />
          <Text style={{ color: '#aaa', marginTop: 8 }}>{t('noReels')}</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(p) => p.id}
          renderItem={({ item, index }) => (
            <ReelItem
              product={item}
              height={height}
              mode={mode}
              topInset={insets.top}
              onLike={() => onLike(item)}
            />
          )}
          pagingEnabled
          snapToInterval={height}
          snapToAlignment="start"
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={C.white}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
        />
      )}

      {/* Category chips over the feed */}
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}>
          {(['all', ...CATEGORIES] as const).map((c) => (
            <Pressable
              key={c}
              onPress={() => setCategory(c)}
              style={[styles.catChip, category === c && { backgroundColor: C.white }]}>
              <Text style={[styles.catText, category === c && { color: C.text }]}>{t(`cat_${c}`)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const ReelItem = memo(function ReelItem({
  product: p,
  height,
  mode,
  topInset,
  onLike,
}: {
  product: Product;
  height: number;
  mode: 'buyer' | 'vendor';
  topInset: number;
  onLike: () => void;
}) {
  const { t, pick, lang, user } = useSession();
  const router = useRouter();
  const speakingId = useSpeaking();
  const speaking = speakingId === `reel-${p.id}`;
  const [expanded, setExpanded] = useState(false);
  const { width } = useWindowDimensions();
  const heart = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(0);
  const image = p.images[0];

  const onImagePress = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (!p.liked) onLike();
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, useNativeDriver: true, friction: 4 }),
        Animated.timing(heart, { toValue: 0, duration: 250, delay: 300, useNativeDriver: true }),
      ]).start();
    }
    lastTap.current = now;
  };

  const share = () =>
    Share.share({
      message: t('shareText', { title: pick(p.title), name: p.vendor?.name ?? '', price: p.price }),
    });

  const listen = () =>
    speaking ? stopSpeaking() : speak(`${pick(p.title)}. ${pick(p.story)}`, lang, `reel-${p.id}`);

  const isMine = user?.id === p.vendorId;

  return (
    <View style={{ height, backgroundColor: '#1a0f08', overflow: 'hidden' }}>
      <Image source={{ uri: media(image?.url) }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,10,4,0.35)' }]} />

      {/* The artisan's real photos — swipe sideways for more angles, double-tap to like. */}
      <View style={{ position: 'absolute', left: 0, right: 0, top: height * 0.11 }}>
        <PhotoCarousel images={p.images} width={width} height={height * 0.6} onTap={onImagePress} dotsBottom={-18} />
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.bigHeart,
          { opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.2] }) }] },
        ]}>
        <Ionicons name="heart" size={110} color="#fff" />
      </Animated.View>

      <LinearGradient
        colors={['rgba(0,0,0,0.45)', 'transparent']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: topInset + 70 }}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.85)']}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: height * 0.5 }}
        pointerEvents="none"
      />

      {/* Right action rail */}
      <View style={styles.rail}>
        <Pressable onPress={() => p.vendor && router.push(`/artisan/${p.vendor.id}`)} style={{ alignItems: 'center' }}>
          <Avatar name={p.vendor?.name ?? '?'} size={46} ring />
        </Pressable>
        <RailButton icon={p.liked ? 'heart' : 'heart-outline'} color={p.liked ? '#FF3B5C' : '#fff'} label={String(p.likes)} onPress={onLike} />
        <RailButton icon={speaking ? 'stop-circle' : 'volume-high'} label={speaking ? t('stop') : t('listen')} onPress={listen} />
        <RailButton icon="paper-plane-outline" label={t('share')} onPress={share} />
      </View>

      {/* Bottom info */}
      <View style={styles.info}>
        <Pressable onPress={() => p.vendor && router.push(`/artisan/${p.vendor.id}`)}>
          <Text style={styles.vendor}>
            {p.vendor?.name}
            {'  '}
            <Text style={styles.vendorMeta}>· {p.craft}</Text>
          </Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={2}>{pick(p.title)}</Text>
        <Pressable onPress={() => setExpanded((e) => !e)}>
          <Text style={styles.story} numberOfLines={expanded ? 8 : 2}>{pick(p.story)}</Text>
        </Pressable>
        {p.origin ? (
          <Text style={styles.origin}>
            <Ionicons name="location" size={12} color="#FCD34D" /> {t('handmadeIn', { place: p.origin })}
          </Text>
        ) : null}
        <View style={styles.buyRow}>
          <View style={styles.pricePill}>
            <Text style={styles.price}>{formatINR(p.price)}</Text>
          </View>
          <Pressable
            onPress={() => router.push(isMine ? `/listing/${p.id}` : `/product/${p.id}`)}
            style={({ pressed }) => [styles.buyBtn, { opacity: pressed ? 0.85 : 1 }]}>
            <Ionicons name={mode === 'buyer' && !isMine ? 'bag-handle' : 'eye'} size={18} color={C.text} />
            <Text style={styles.buyText}>{mode === 'buyer' && !isMine ? t('buyNow') : isMine ? t('edit') : t('view')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function RailButton({
  icon,
  label,
  onPress,
  color = '#fff',
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable onPress={onPress} style={{ alignItems: 'center', gap: 3 }} hitSlop={8}>
      <Ionicons name={icon} size={32} color={color} />
      <Text style={styles.railLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  catText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  bigHeart: { position: 'absolute', alignSelf: 'center', top: '35%' },
  rail: { position: 'absolute', right: 12, bottom: 150, alignItems: 'center', gap: 20 },
  railLabel: { color: '#fff', fontSize: 12, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  info: { position: 'absolute', left: 16, right: 84, bottom: 20, gap: 6 },
  vendor: { color: '#fff', fontWeight: '800', fontSize: 15 },
  vendorMeta: { color: '#FDE68A', fontWeight: '600', fontSize: 13 },
  title: { color: '#fff', fontSize: 21, fontWeight: '800', lineHeight: 26 },
  story: { color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20 },
  origin: { color: '#FCD34D', fontSize: 12, fontWeight: '600' },
  buyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  pricePill: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  price: { color: '#fff', fontSize: 18, fontWeight: '800' },
  buyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.accent,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  buyText: { color: C.text, fontWeight: '800', fontSize: 15 },
});
