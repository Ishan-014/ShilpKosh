import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, R, shadow } from '@/constants/theme';
import { media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Product } from '@/lib/types';
import { Badge } from './ui';

export function ProductTile({ product: p, onPress, showStatus }: { product: Product; onPress: () => void; showStatus?: boolean }) {
  const { pick, t } = useSession();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.9 : 1 }]}>
      <Image source={{ uri: media(p.images[0]?.url) }} style={styles.img} contentFit="cover" transition={150} />
      {showStatus && (
        <View style={{ position: 'absolute', top: 8, left: 8 }}>
          <Badge
            label={t(p.status === 'published' ? 'published' : p.status === 'draft' ? 'draft' : 'hidden')}
            tone={p.status === 'published' ? 'green' : p.status === 'draft' ? 'amber' : 'neutral'}
          />
        </View>
      )}
      <View style={{ padding: 10, gap: 2 }}>
        <Text numberOfLines={2} style={styles.title}>{pick(p.title)}</Text>
        {!showStatus && p.vendor && <Text numberOfLines={1} style={styles.meta}>{p.vendor.name}</Text>}
        <View style={styles.row}>
          <Text style={styles.price}>{formatINR(p.price)}</Text>
          <View style={styles.row}>
            <Ionicons name={p.liked ? 'heart' : 'heart-outline'} size={14} color={p.liked ? '#E11D48' : C.muted} />
            <Text style={styles.meta}>{p.likes}</Text>
            {showStatus && (
              <>
                <Ionicons name="eye-outline" size={14} color={C.muted} style={{ marginLeft: 6 }} />
                <Text style={styles.meta}>{p.views}</Text>
              </>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, backgroundColor: C.card, borderRadius: R.md, overflow: 'hidden', ...shadow },
  img: { width: '100%', aspectRatio: 1, backgroundColor: '#F3E8DA' },
  title: { fontWeight: '700', color: C.text, fontSize: 14, minHeight: 36 },
  meta: { color: C.muted, fontSize: 12, marginLeft: 3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { color: C.primary, fontWeight: '800', fontSize: 15 },
});
