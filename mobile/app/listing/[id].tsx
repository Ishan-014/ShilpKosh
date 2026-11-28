import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { PhotoManager } from '@/components/PhotoManager';
import { Badge, Button, Card, Chip, ErrorView, Header, Input, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { CATEGORIES, type Bilingual, type Category, type Lang, type Product } from '@/lib/types';
import { speak, stopSpeaking, useSpeaking } from '@/lib/voice';

export default function EditListing() {
  const { id, fresh, tip } = useLocalSearchParams<{ id: string; fresh?: string; tip?: string }>();
  const { t, lang, pick } = useSession();
  const router = useRouter();
  const speakingId = useSpeaking();
  const [p, setP] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editLang, setEditLang] = useState<Lang>(lang);
  const [title, setTitle] = useState<Bilingual>({ en: '', hi: '' });
  const [description, setDescription] = useState<Bilingual>({ en: '', hi: '' });
  const [story, setStory] = useState<Bilingual>({ en: '', hi: '' });
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [category, setCategory] = useState<Category>('other');
  const [tags, setTags] = useState('');
  const [materials, setMaterials] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    api
      .product(id)
      .then((prod) => {
        setP(prod);
        setTitle(prod.title);
        setDescription(prod.description);
        setStory(prod.story);
        setPrice(String(prod.price));
        setStock(String(prod.stock));
        setCategory(prod.category);
        setTags(prod.tags.join(', '));
        setMaterials(prod.materials.join(', '));
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!p) return <Screen><Loading /></Screen>;

  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

  const save = async (status?: Product['status'], key = 'save') => {
    setSaving(key);
    try {
      const updated = await api.updateProduct(p.id, {
        title,
        description,
        story,
        price: Number(price) || 0,
        stock: Number(stock) || 0,
        category,
        tags: split(tags),
        materials: split(materials),
        ...(status ? { status } : {}),
      });
      setP(updated);
      if (status === 'published' && p.status !== 'published') {
        Alert.alert('🎉', t('publishedToast'));
        router.replace({ pathname: '/reels', params: { focus: p.id } });
      } else if (!status) {
        Alert.alert('✓', t('saved'));
      }
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSaving(null);
    }
  };

  const remove = () =>
    Alert.alert(t('deleteConfirm'), pick(p.title), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          await api.deleteProduct(p.id).catch(() => {});
          router.back();
        },
      },
    ]);

  const setL = (setter: (b: Bilingual) => void, cur: Bilingual) => (v: string) => setter({ ...cur, [editLang]: v });

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header
          title={fresh ? t('reviewListing') : t('editProduct')}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/shop'))}
          right={
            <Badge
              label={t(p.status === 'published' ? 'published' : p.status === 'draft' ? 'draft' : 'hidden')}
              tone={p.status === 'published' ? 'green' : p.status === 'draft' ? 'amber' : 'neutral'}
            />
          }
        />
        <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <PhotoManager product={p} onChange={setP} />

          {p.status === 'published' && (
            <Card onPress={() => router.push(`/kit/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
              <View style={styles.kitIcon}>
                <Ionicons name="qr-code" size={24} color={C.green} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{t('marketingKit')}</Txt>
                <Txt variant="small">{t('verifiedHandmade')} · {t('marketingKitSub')}</Txt>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.muted} />
            </Card>
          )}

          {tip ? (
            <View style={styles.tip}>
              <Ionicons name="bulb" size={18} color="#92400E" />
              <Text style={{ flex: 1, color: '#92400E' }}>
                <Text style={{ fontWeight: '800' }}>{t('photoTip')}: </Text>
                {tip}
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.sm }}>
            <Txt variant="small" style={{ fontWeight: '700' }}>{t('editIn')}:</Txt>
            <Chip label="हिन्दी" active={editLang === 'hi'} onPress={() => setEditLang('hi')} />
            <Chip label="English" active={editLang === 'en'} onPress={() => setEditLang('en')} />
            <View style={{ flex: 1 }} />
            <Pressable
              hitSlop={8}
              onPress={() =>
                speakingId === 'listing' ? stopSpeaking() : speak(`${title[editLang]}. ${description[editLang]}. ${story[editLang]}`, editLang, 'listing')
              }>
              <Ionicons name={speakingId === 'listing' ? 'stop-circle' : 'volume-high'} size={26} color={C.primary} />
            </Pressable>
          </View>

          <Input label={t('title')} value={title[editLang]} onChangeText={setL(setTitle, title)} />
          <Input label={t('description')} value={description[editLang]} onChangeText={setL(setDescription, description)} multiline />
          <Input label={t('story')} value={story[editLang]} onChangeText={setL(setStory, story)} multiline />

          <View style={{ flexDirection: 'row', gap: SP.md }}>
            <View style={{ flex: 1 }}>
              <Input label={t('price')} value={price} onChangeText={setPrice} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={t('stock')} value={stock} onChangeText={setStock} keyboardType="number-pad" />
            </View>
          </View>

          {p.priceReasoning && (
            <Card style={{ backgroundColor: C.greenSoft, gap: 6, shadowOpacity: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="calculator" size={18} color={C.green} />
                <Text style={{ fontWeight: '800', color: C.green }}>{t('whyThisPrice')}</Text>
              </View>
              <Text style={{ color: '#14532D', lineHeight: 20 }}>{pick(p.priceReasoning)}</Text>
            </Card>
          )}

          <View style={{ gap: 8 }}>
            <Txt variant="small" style={{ fontWeight: '600', color: C.text }}>{t('category')}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={t(`cat_${c}`)} active={category === c} onPress={() => setCategory(c)} />
              ))}
            </View>
          </View>
          <Input label={t('materials')} value={materials} onChangeText={setMaterials} />
          <Input label={t('tags')} value={tags} onChangeText={setTags} autoCapitalize="none" />

          {p.captions && (
            <Card style={{ gap: SP.md }}>
              <Txt variant="h3">{t('captions')}</Txt>
              {(['instagram', 'whatsapp'] as const).map((k) => (
                <View key={k} style={styles.caption}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name={k === 'instagram' ? 'logo-instagram' : 'logo-whatsapp'} size={18} color={k === 'instagram' ? '#C13584' : '#25D366'} />
                    <Text style={{ fontWeight: '800', color: C.text, flex: 1 }}>{t(k)}</Text>
                    <Button size="sm" variant="ghost" icon="share-social" title={t('share')} onPress={() => Share.share({ message: p.captions![k] })} />
                  </View>
                  <Text style={{ color: C.text, lineHeight: 20 }} selectable>{p.captions![k]}</Text>
                </View>
              ))}
            </Card>
          )}

          {p.status === 'published' ? (
            <>
              <Button title={t('saveChanges')} icon="save" size="lg" loading={saving === 'save'} onPress={() => save()} />
              <Button title={t('hide')} icon="eye-off" variant="ghost" loading={saving === 'hide'} onPress={() => save('hidden', 'hide')} />
            </>
          ) : (
            <>
              <Button title={t('publish')} icon="rocket" size="lg" loading={saving === 'pub'} onPress={() => save('published', 'pub')} />
              <Button title={t('saveChanges')} icon="save" variant="ghost" loading={saving === 'save'} onPress={() => save()} />
            </>
          )}
          <Button title={t('delete')} icon="trash" variant="danger" onPress={remove} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kitIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 8, backgroundColor: C.accentSoft, padding: SP.md, borderRadius: R.md, alignItems: 'flex-start' },
  caption: { backgroundColor: C.bg, borderRadius: R.md, padding: SP.md, gap: 6 },
});
