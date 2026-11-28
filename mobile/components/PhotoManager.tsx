import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, R } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Product } from '@/lib/types';
import { PhotoCarousel } from './PhotoCarousel';
import { Chip, Txt } from './ui';

const MAX_PHOTOS = 6;

/** View, add, remove and reorder a product's real photos (first = cover). */
export function PhotoManager({ product: p, onChange }: { product: Product; onChange: (p: Product) => void }) {
  const { t } = useSession();
  const [width, setWidth] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);

  const add = async (source: 'camera' | 'gallery') => {
    let res: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert(t('cameraPermission'));
      res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    } else {
      res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        allowsMultipleSelection: true,
        selectionLimit: MAX_PHOTOS - p.images.length,
      });
    }
    if (res.canceled || !res.assets?.length) return;
    setBusy(true);
    try {
      let latest = p;
      for (const a of res.assets.slice(0, MAX_PHOTOS - p.images.length)) latest = await api.addImage(p.id, a.uri);
      onChange(latest);
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const setImages = async (images: Product['images']) => {
    setBusy(true);
    try {
      onChange(await api.updateProduct(p.id, { images }));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {p.images.length > 0 ? (
        <View style={styles.box}>
          <PhotoCarousel images={p.images} width={width} height={width} showOriginal={showOriginal} background="#fff" dotsBottom={58} />
          <View style={styles.toggle}>
            <Chip label={t('studio')} active={!showOriginal} onPress={() => setShowOriginal(false)} icon="sparkles" />
            <Chip label={t('original')} active={showOriginal} onPress={() => setShowOriginal(true)} icon="image-outline" />
          </View>
        </View>
      ) : (
        <View style={[styles.box, styles.empty, { height: width * 0.6 }]}>
          <Ionicons name="camera-outline" size={40} color={C.primary} />
          <Txt style={{ textAlign: 'center', fontWeight: '700', color: C.primary }}>{t('needPhoto')}</Txt>
        </View>
      )}

      <Txt variant="small">{t('photosHint')}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {p.images.map((img, i) => (
          <View key={img.url}>
            <View style={styles.thumb}>
              <Image source={{ uri: media(img.url) }} style={StyleSheet.absoluteFill} contentFit="cover" />
              {i === 0 && (
                <View style={styles.coverTag}>
                  <Text style={styles.coverText}>{t('cover')}</Text>
                </View>
              )}
            </View>
            <View style={styles.actions}>
              {i > 0 && (
                <Pressable hitSlop={6} disabled={busy} onPress={() => setImages([img, ...p.images.filter((_, j) => j !== i)])}>
                  <Ionicons name="star-outline" size={18} color={C.primary} />
                </Pressable>
              )}
              <Pressable hitSlop={6} disabled={busy} onPress={() => setImages(p.images.filter((_, j) => j !== i))}>
                <Ionicons name="trash-outline" size={18} color={C.red} />
              </Pressable>
            </View>
          </View>
        ))}
        {p.images.length < MAX_PHOTOS && (
          <View style={{ gap: 6 }}>
            <Pressable onPress={() => add('camera')} disabled={busy} style={[styles.thumb, styles.add]}>
              {busy ? <ActivityIndicator color={C.primary} /> : <Ionicons name="camera" size={24} color={C.primary} />}
            </Pressable>
            <Pressable onPress={() => add('gallery')} disabled={busy} style={styles.addSmall}>
              <Ionicons name="images" size={16} color={C.primary} />
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: R.lg, overflow: 'hidden', backgroundColor: '#fff' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 2, borderStyle: 'dashed', borderColor: C.border },
  toggle: { flexDirection: 'row', gap: 8, position: 'absolute', bottom: 12, alignSelf: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F3E8DA' },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.border, borderStyle: 'dashed', backgroundColor: C.card },
  addSmall: { height: 26, borderRadius: 8, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 6, minHeight: 20 },
  coverTag: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(194,65,12,0.9)', paddingVertical: 2 },
  coverText: { color: '#fff', fontSize: 10, fontWeight: '800', textAlign: 'center' },
});
