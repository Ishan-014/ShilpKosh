import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MicButton } from '@/components/MicButton';
import { Button, Card, Header, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ProductImage } from '@/lib/types';

const MAX_PHOTOS = 6;
type StepState = 'pending' | 'running' | 'done' | 'skipped' | 'error';
interface Photo {
  key: string;
  localUri: string;
  state: 'running' | 'done' | 'error';
  image?: ProductImage;
  job: Promise<ProductImage | null>;
}

export default function NewListing() {
  const { t, lang } = useSession();
  const router = useRouter();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Record<'photo' | 'voice' | 'write' | 'price', StepState>>({
    photo: 'pending',
    voice: 'pending',
    write: 'pending',
    price: 'pending',
  });

  const update = (key: string, patch: Partial<Photo>) =>
    setPhotos((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const addPhotos = (uris: string[]) => {
    const room = MAX_PHOTOS - photos.length;
    const added: Photo[] = uris.slice(0, room).map((localUri, i) => {
      const key = `${Date.now()}-${i}`;
      const job = api
        .processImage(localUri)
        .then((image) => {
          update(key, { state: 'done', image });
          return image;
        })
        .catch((e) => {
          update(key, { state: 'error' });
          Alert.alert(t('somethingWrong'), (e as Error).message);
          return null;
        });
      return { key, localUri, state: 'running', job };
    });
    setPhotos((prev) => [...prev, ...added]);
    if (photos.length === 0) setSelected(0);
  };

  const pick = async (source: 'camera' | 'gallery') => {
    if (photos.length >= MAX_PHOTOS) return;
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
        selectionLimit: MAX_PHOTOS - photos.length,
      });
    }
    if (res.canceled || !res.assets?.length) return;
    addPhotos(res.assets.map((a) => a.uri));
  };

  const remove = (key: string) => {
    setPhotos((prev) => prev.filter((p) => p.key !== key));
    setSelected(0);
  };

  const makeCover = (key: string) => {
    setPhotos((prev) => {
      const p = prev.find((x) => x.key === key);
      return p ? [p, ...prev.filter((x) => x.key !== key)] : prev;
    });
    setSelected(0);
  };

  const onRecorded = async (uri: string) => {
    setTranscribing(true);
    try {
      const { text } = await api.transcribe(uri, lang);
      setTranscript((prev) => (prev ? `${prev} ${text}` : text));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setTranscribing(false);
    }
  };

  const create = async () => {
    if (photos.length === 0) return Alert.alert(t('needPhoto'));
    setRunning(true);
    setSteps({ photo: 'running', voice: transcript.trim() ? 'done' : 'skipped', write: 'pending', price: 'pending' });
    try {
      const images = (await Promise.all(photos.map((p) => p.job))).filter(Boolean) as ProductImage[];
      if (!images.length) throw new Error(t('needPhoto'));
      setSteps((s) => ({ ...s, photo: 'done', write: 'running' }));
      const tick = setTimeout(() => setSteps((s) => ({ ...s, price: 'running' })), 2500);
      const { product, photoTips } = await api.generateListing({ images, transcript: transcript.trim() });
      clearTimeout(tick);
      setSteps((s) => ({ ...s, write: 'done', price: 'done' }));
      await new Promise((r) => setTimeout(r, 500));
      router.replace({ pathname: '/listing/[id]', params: { id: product.id, fresh: '1', tip: photoTips ? photoTips[lang] : '' } });
    } catch (e) {
      setRunning(false);
      Alert.alert(t('somethingWrong'), (e as Error).message);
    }
  };

  const current = photos[selected];
  const shownUri = current ? (showOriginal || !current.image ? current.localUri : media(current.image.url)) : undefined;

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={t('newListing')} onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: SP.lg, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          {/* Step 1: real photos */}
          <Card style={{ gap: SP.md }}>
            <Txt variant="h3">{t('step1Photo')}</Txt>
            <Txt variant="small">{t('photosHint')}</Txt>
            {current ? (
              <>
                <View style={styles.photoBox}>
                  <Image source={{ uri: shownUri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={200} />
                  {current.state === 'running' && (
                    <View style={styles.photoOverlay}>
                      <ActivityIndicator color="#fff" size="large" />
                      <Text style={styles.overlayText}>{t('cleaningPhoto')}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.photoMeta}>
                  {current.state === 'done' && current.image && (
                    <>
                      <Ionicons
                        name={current.image.bgRemoved ? 'sparkles' : 'information-circle'}
                        size={16}
                        color={current.image.bgRemoved ? C.green : C.muted}
                      />
                      <Text style={{ color: current.image.bgRemoved ? C.green : C.muted, fontWeight: '700', flex: 1 }}>
                        {current.image.bgRemoved ? t('photoCleaned') : t('photoNotCleaned')}
                      </Text>
                      <Button size="sm" variant="ghost" title={showOriginal ? t('studio') : t('original')} onPress={() => setShowOriginal((v) => !v)} />
                    </>
                  )}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {photos.map((p, i) => (
                    <View key={p.key}>
                      <Pressable onPress={() => setSelected(i)} style={[styles.thumb, i === selected && styles.thumbActive]}>
                        <Image source={{ uri: p.image ? media(p.image.url) : p.localUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                        {p.state === 'running' && <ActivityIndicator style={StyleSheet.absoluteFill} color={C.primary} />}
                        {p.state === 'error' && <Ionicons name="alert-circle" size={22} color={C.red} style={{ position: 'absolute', top: 4, left: 4 }} />}
                        {i === 0 && (
                          <View style={styles.coverTag}>
                            <Text style={styles.coverText}>{t('cover')}</Text>
                          </View>
                        )}
                      </Pressable>
                      <View style={styles.thumbActions}>
                        {i > 0 && (
                          <Pressable hitSlop={6} onPress={() => makeCover(p.key)}>
                            <Ionicons name="star-outline" size={18} color={C.primary} />
                          </Pressable>
                        )}
                        <Pressable hitSlop={6} onPress={() => remove(p.key)}>
                          <Ionicons name="trash-outline" size={18} color={C.red} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                  {photos.length < MAX_PHOTOS && (
                    <View style={{ gap: 6 }}>
                      <Pressable onPress={() => pick('camera')} style={[styles.thumb, styles.addThumb]}>
                        <Ionicons name="camera" size={24} color={C.primary} />
                      </Pressable>
                      <Pressable onPress={() => pick('gallery')} style={styles.addSmall}>
                        <Ionicons name="images" size={16} color={C.primary} />
                      </Pressable>
                    </View>
                  )}
                </ScrollView>
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: SP.md }}>
                <View style={{ flex: 1 }}>
                  <Button title={t('takePhoto')} icon="camera" variant="secondary" onPress={() => pick('camera')} style={{ paddingVertical: 34 }} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title={t('fromGallery')} icon="images" variant="secondary" onPress={() => pick('gallery')} style={{ paddingVertical: 34 }} />
                </View>
              </View>
            )}
          </Card>

          {/* Step 2: voice */}
          <Card style={{ gap: SP.sm, alignItems: 'center' }}>
            <Txt variant="h3" style={{ alignSelf: 'flex-start' }}>{t('step2Voice')}</Txt>
            <Txt variant="small" style={{ alignSelf: 'flex-start' }}>{t('voicePrompt')}</Txt>
            <Txt variant="small" style={{ alignSelf: 'flex-start', fontStyle: 'italic' }}>{t('voiceExample')}</Txt>
            <MicButton onRecorded={onRecorded} busy={transcribing} />
            <TextInput
              value={transcript}
              onChangeText={setTranscript}
              placeholder={t('orType')}
              placeholderTextColor="#B7A595"
              multiline
              style={styles.transcript}
            />
          </Card>

          {/* Step 3: agent */}
          {running ? (
            <Card style={{ gap: SP.md, borderWidth: 2, borderColor: C.primarySoft }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.sm }}>
                <Ionicons name="sparkles" size={20} color={C.primary} />
                <Txt variant="h3">{t('agentWorking')}</Txt>
              </View>
              <StepRow state={steps.photo} label={t('agentStepPhoto')} />
              <StepRow state={steps.voice} label={t('agentStepVoice')} />
              <StepRow state={steps.write} label={t('agentStepWrite')} />
              <StepRow state={steps.price} label={t('agentStepPrice')} />
            </Card>
          ) : (
            <>
              {photos.length === 0 && <Txt variant="small" style={{ textAlign: 'center' }}>{t('needPhoto')}</Txt>}
              <Button
                title={t('createListing')}
                icon="sparkles"
                size="lg"
                onPress={create}
                disabled={transcribing || photos.length === 0}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function StepRow({ state, label }: { state: StepState; label: string }) {
  const icon =
    state === 'done' ? (
      <Ionicons name="checkmark-circle" size={22} color={C.green} />
    ) : state === 'running' ? (
      <ActivityIndicator color={C.primary} />
    ) : state === 'error' ? (
      <Ionicons name="alert-circle" size={22} color={C.red} />
    ) : state === 'skipped' ? (
      <Ionicons name="remove-circle-outline" size={22} color={C.border} />
    ) : (
      <Ionicons name="ellipse-outline" size={22} color={C.border} />
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
      <View style={{ width: 24, alignItems: 'center' }}>{icon}</View>
      <Text style={{ flex: 1, color: state === 'pending' || state === 'skipped' ? C.muted : C.text, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photoBox: { width: '100%', aspectRatio: 1, borderRadius: R.md, overflow: 'hidden', backgroundColor: '#F3E8DA' },
  photoOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(43,22,8,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  overlayText: { color: '#fff', fontWeight: '700' },
  photoMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  thumb: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F3E8DA', borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: C.primary },
  addThumb: { alignItems: 'center', justifyContent: 'center', borderColor: C.border, borderStyle: 'dashed', backgroundColor: C.card },
  addSmall: { height: 26, borderRadius: 8, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  thumbActions: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 6, minHeight: 20 },
  coverTag: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(194,65,12,0.9)', paddingVertical: 2 },
  coverText: { color: '#fff', fontSize: 10, fontWeight: '800', textAlign: 'center' },
  transcript: {
    alignSelf: 'stretch',
    minHeight: 70,
    backgroundColor: C.bg,
    borderRadius: R.md,
    padding: SP.md,
    fontSize: 16,
    color: C.text,
    textAlignVertical: 'top',
  },
});
