import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { media } from '@/lib/api';
import type { ProductImage } from '@/lib/types';

/**
 * Horizontal swipe through a product's real photos, with page dots.
 * `onTap` fires on every tap (the reels use it for double-tap-to-like).
 */
export function PhotoCarousel({
  images,
  width,
  height,
  showOriginal,
  onTap,
  dotsBottom = 12,
  background = 'transparent',
}: {
  images: ProductImage[];
  width: number;
  height: number;
  showOriginal?: boolean;
  onTap?: () => void;
  dotsBottom?: number;
  background?: string;
}) {
  const [index, setIndex] = useState(0);
  const ref = useRef<FlatList<ProductImage>>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (i !== index) setIndex(i);
  };

  if (width <= 0) return null;

  return (
    <View style={{ width, height }}>
      <FlatList
        ref={ref}
        data={images}
        keyExtractor={(img, i) => `${img.url}-${i}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        nestedScrollEnabled
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <Pressable onPress={onTap} style={{ width, height, backgroundColor: background }}>
            <Image
              source={{ uri: media(showOriginal ? item.originalUrl : item.url) }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              transition={150}
            />
          </Pressable>
        )}
      />
      {images.length > 1 && (
        <View style={[styles.dots, { bottom: dotsBottom }]} pointerEvents="none">
          {images.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)', borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.2)' },
  dotActive: { backgroundColor: '#fff', width: 18 },
});
