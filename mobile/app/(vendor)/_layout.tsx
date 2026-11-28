import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { View } from 'react-native';
import { C } from '@/constants/theme';
import { useSession } from '@/lib/session';

export default function VendorTabs() {
  const { user, t } = useSession();
  const router = useRouter();
  if (!user) return <Redirect href="/welcome" />;
  if (user.role !== 'vendor') return <Redirect href="/feed" />;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: route.name === 'reels' ? C.white : C.primary,
        tabBarInactiveTintColor: route.name === 'reels' ? '#9CA3AF' : C.muted,
        tabBarStyle: route.name === 'reels' ? { backgroundColor: '#000', borderTopColor: '#222' } : { backgroundColor: C.card },
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
      })}>
      <Tabs.Screen
        name="home"
        options={{ title: t('tabHome'), tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="reels"
        options={{ title: t('tabReels'), tabBarIcon: ({ color, size }) => <Ionicons name="play-circle" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: t('tabAdd'),
          tabBarIcon: () => (
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: C.primary,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: -18,
                borderWidth: 4,
                borderColor: C.card,
              }}>
              <Ionicons name="add" size={30} color="#fff" />
            </View>
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/listing/new');
          },
        }}
      />
      <Tabs.Screen
        name="sahayak"
        options={{ title: t('tabSahayak'), tabBarIcon: ({ color, size }) => <Ionicons name="sparkles" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="shop"
        options={{ title: t('tabShop'), tabBarIcon: ({ color, size }) => <Ionicons name="storefront" color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
