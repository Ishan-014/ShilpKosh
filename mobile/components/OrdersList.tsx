import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { OrderCard } from './OrderCard';
import { Button, Empty, Header, Loading, Screen } from './ui';
import { SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Order } from '@/lib/types';

/** Orders list — used by artisans (their sales) and buyers (their purchases). */
export function OrdersList({ as, showBack }: { as: 'vendor' | 'buyer'; showBack?: boolean }) {
  const { t } = useSession();
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrders(await api.orders());
    } catch {
      setOrders([]);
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
        title={as === 'vendor' ? t('tabOrders') : t('myOrders')}
        onBack={showBack ? () => router.back() : undefined}
        right={<Button size="sm" variant="secondary" icon="construct-outline" title={t('requestsShort')} onPress={() => router.push('/requests')} />}
      />
      {!orders ? (
        <Loading />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.md, flexGrow: 1 }}
          renderItem={({ item }) => (
            <OrderCard order={item} as={as} onChange={(n) => setOrders((prev) => prev?.map((x) => (x.id === n.id ? n : x)) ?? null)} />
          )}
          ListEmptyComponent={<Empty icon="receipt-outline" text={as === 'vendor' ? t('noOrdersYet') : t('ordersEmpty')} />}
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
