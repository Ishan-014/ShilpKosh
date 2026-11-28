import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ProductTile } from '@/components/ProductTile';
import { Chip, Empty, ErrorView, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { CATEGORIES, type Product } from '@/lib/types';

export default function Explore() {
  const { t } = useSession();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      setError(null);
      setItems(await api.products({ q, category }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    const h = setTimeout(load, 250);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, category]);

  return (
    <Screen>
      <View style={{ paddingHorizontal: SP.lg, paddingTop: SP.sm, gap: SP.md }}>
        <Txt variant="h1">{t('tabExplore')}</Txt>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('search')}
            placeholderTextColor="#B7A595"
            style={{ flex: 1, fontSize: 16, color: C.text, paddingVertical: 10 }}
            returnKeyType="search"
          />
          {q ? <Ionicons name="close-circle" size={18} color={C.muted} onPress={() => setQ('')} /> : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: SP.lg, paddingBottom: SP.md }}>
        {(['all', ...CATEGORIES] as const).map((c) => (
          <Chip key={c} label={t(`cat_${c}`)} active={category === c} onPress={() => setCategory(c)} />
        ))}
      </ScrollView>
      {error ? (
        <ErrorView message={error} onRetry={load} retryLabel={t('retry')} />
      ) : (
        <FlatList
          data={items ?? []}
          keyExtractor={(p) => p.id}
          numColumns={2}
          columnWrapperStyle={{ gap: SP.md }}
          contentContainerStyle={{ paddingHorizontal: SP.lg, paddingBottom: SP.xl, gap: SP.md, flexGrow: 1 }}
          renderItem={({ item }) => (
            <View style={{ flex: 1, maxWidth: '50%' }}>
              <ProductTile product={item} onPress={() => router.push(`/product/${item.id}`)} />
            </View>
          )}
          ListEmptyComponent={items ? <Empty icon="search" text={t('noReels')} /> : undefined}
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

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.card,
    borderRadius: R.md,
    paddingHorizontal: SP.md,
    borderWidth: 1.5,
    borderColor: C.border,
  },
});
