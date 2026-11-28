import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import { C } from '@/constants/theme';
import { useSession } from '@/lib/session';

export default function BuyerTabs() {
  const { user, t } = useSession();
  if (!user) return <Redirect href="/welcome" />;
  if (user.role !== 'buyer') return <Redirect href="/home" />;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: route.name === 'feed' ? C.white : C.primary,
        tabBarInactiveTintColor: route.name === 'feed' ? '#9CA3AF' : C.muted,
        tabBarStyle: route.name === 'feed' ? { backgroundColor: '#000', borderTopColor: '#222' } : { backgroundColor: C.card },
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
      })}>
      <Tabs.Screen
        name="feed"
        options={{ title: t('tabReels'), tabBarIcon: ({ color, size }) => <Ionicons name="play-circle" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="explore"
        options={{ title: t('tabExplore'), tabBarIcon: ({ color, size }) => <Ionicons name="compass" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="saved"
        options={{ title: t('tabSaved'), tabBarIcon: ({ color, size }) => <Ionicons name="heart" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="orders"
        options={{ title: t('tabOrders'), tabBarIcon: ({ color, size }) => <Ionicons name="receipt" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: t('tabProfile'), tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
