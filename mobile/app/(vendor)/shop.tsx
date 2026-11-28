import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { ProductTile } from '@/components/ProductTile';
import { Button, Empty, Header, Screen } from '@/components/ui';
import { SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Product } from '@/lib/types';

export default function MyShop() {
  const { t } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Product[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api.products({ mine: true }));
    } catch {
      setItems([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Screen>
      <Header
        title={t('tabShop')}
        subtitle={items ? `${items.length} ${t('products')}` : undefined}
        right={<Button size="sm" title={t('tabOrders')} icon="receipt-outline" variant="secondary" onPress={() => router.push('/vendor/orders')} />}
      />
      <FlatList
        data={items ?? []}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: SP.md }}
        contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.md, flexGrow: 1 }}
        renderItem={({ item }) => (
          <View style={{ flex: 1, maxWidth: '50%' }}>
            <ProductTile product={item} showStatus onPress={() => router.push(`/listing/${item.id}`)} />
          </View>
        )}
        ListEmptyComponent={
          items ? (
            <Empty
              icon="storefront-outline"
              text={t('noProductsYet')}
              action={<Button title={t('addByVoice')} icon="mic" onPress={() => router.push('/listing/new')} />}
            />
          ) : undefined
        }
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
    </Screen>
  );
}
