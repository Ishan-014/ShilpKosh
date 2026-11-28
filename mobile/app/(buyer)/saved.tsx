import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { ProductTile } from '@/components/ProductTile';
import { Empty, Header, Screen } from '@/components/ui';
import { SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Product } from '@/lib/types';

export default function Saved() {
  const { t } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Product[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.wishlist().then(setItems).catch(() => setItems([]));
    }, []),
  );

  return (
    <Screen>
      <Header title={t('tabSaved')} />
      <FlatList
        data={items ?? []}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: SP.md }}
        contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.md, flexGrow: 1 }}
        renderItem={({ item }) => (
          <View style={{ flex: 1, maxWidth: '50%' }}>
            <ProductTile product={item} onPress={() => router.push(`/product/${item.id}`)} />
          </View>
        )}
        ListEmptyComponent={items ? <Empty icon="heart-outline" text={t('savedEmpty')} /> : undefined}
      />
    </Screen>
  );
}
