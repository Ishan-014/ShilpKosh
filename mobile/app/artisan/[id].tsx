import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Avatar';
import { ProductTile } from '@/components/ProductTile';
import { ErrorView, Loading, Screen, Txt } from '@/components/ui';
import { C, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Product, VendorSummary } from '@/lib/types';

export default function ArtisanPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, pick } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ vendor: VendorSummary; stats: { products: number; likes: number }; products: Product[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.vendor(id).then(setData).catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!data) return <Screen><Loading /></Screen>;
  const v = data.vendor;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        data={data.products}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: SP.md, paddingHorizontal: SP.lg }}
        contentContainerStyle={{ gap: SP.md, paddingBottom: 40 }}
        ListHeaderComponent={
          <View style={{ gap: SP.lg, marginBottom: SP.sm }}>
            <LinearGradient colors={[C.primary, '#EA580C', C.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 56 }]}>
              <Pressable onPress={() => router.back()} style={[styles.back, { top: insets.top + 8 }]}>
                <Ionicons name="arrow-back" size={22} color="#fff" />
              </Pressable>
              <Avatar name={v.name} size={84} ring />
              <Text style={styles.name}>{v.name}</Text>
              <Text style={styles.meta}>{[v.craft, v.region].filter(Boolean).join(' · ')}</Text>
              <View style={styles.statsRow}>
                <Stat value={data.stats.products} label={t('products')} />
                <Stat value={data.stats.likes} label={t('likes')} />
              </View>
            </LinearGradient>
            {v.bio && (
              <View style={{ paddingHorizontal: SP.lg, gap: 6 }}>
                <Txt variant="label">{t('aboutMe')}</Txt>
                <Txt style={{ fontStyle: 'italic' }}>“{pick(v.bio)}”</Txt>
              </View>
            )}
            <Txt variant="h3" style={{ paddingHorizontal: SP.lg }}>{t('artisanProducts')}</Txt>
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ flex: 1, maxWidth: '50%' }}>
            <ProductTile product={item} onPress={() => router.push(`/product/${item.id}`)} />
          </View>
        )}
      />
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', minWidth: 80 }}>
      <Text style={{ color: '#fff', fontSize: 22, fontWeight: '900' }}>{value}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.85)', fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingBottom: SP.xl, gap: 6, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  back: { position: 'absolute', left: SP.lg, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' },
  name: { color: '#fff', fontSize: 26, fontWeight: '900', marginTop: 8 },
  meta: { color: 'rgba(255,255,255,0.92)', fontWeight: '600' },
  statsRow: { flexDirection: 'row', gap: SP.xl, marginTop: SP.md },
});
