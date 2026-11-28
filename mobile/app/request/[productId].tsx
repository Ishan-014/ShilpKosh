import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MicButton } from '@/components/MicButton';
import { Button, Card, Header, Input, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Product, RequestType } from '@/lib/types';

/** Buyer asks the artisan for a custom piece or a bulk / corporate-gifting quote. */
export default function NewRequest() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { t, pick, lang } = useSession();
  const router = useRouter();
  const [p, setP] = useState<Product | null>(null);
  const [type, setType] = useState<RequestType>('custom');
  const [quantity, setQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api.product(productId).then(setP).catch(() => router.back());
  }, [productId, router]);

  if (!p) return <Screen><Loading /></Screen>;

  const onRecorded = async (uri: string) => {
    setTranscribing(true);
    try {
      const { text } = await api.transcribe(uri, lang);
      setDescription((d) => (d ? `${d} ${text}` : text));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setTranscribing(false);
    }
  };

  const submit = async () => {
    if (!description.trim()) return Alert.alert(t('whatDoYouNeed'));
    setSending(true);
    try {
      await api.createRequest({
        productId: p.id,
        type,
        quantity: Math.max(1, Number(quantity) || 1),
        description: description.trim(),
        budget: Number(budget) > 0 ? Number(budget) : undefined,
        neededBy: neededBy.trim() || undefined,
      });
      Alert.alert('✓', t('requestSent'));
      router.replace('/requests');
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const TypeCard = ({ value, icon, title, sub }: { value: RequestType; icon: 'color-palette' | 'business'; title: string; sub: string }) => (
    <Pressable onPress={() => { setType(value); if (value === 'bulk' && Number(quantity) < 10) setQuantity('25'); }} style={[styles.type, type === value && styles.typeActive]}>
      <Ionicons name={icon} size={24} color={type === value ? C.primary : C.muted} />
      <Text style={{ fontWeight: '800', color: C.text, textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>{sub}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={t('customOrBulk')} onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Card style={{ flexDirection: 'row', gap: SP.md, alignItems: 'center' }}>
            <Image source={{ uri: media(p.images[0]?.url) }} style={styles.thumb} contentFit="cover" />
            <View style={{ flex: 1 }}>
              <Txt variant="h3" numberOfLines={2}>{pick(p.title)}</Txt>
              <Txt variant="small">{p.vendor?.name} · {formatINR(p.price)}</Txt>
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: SP.md }}>
            <TypeCard value="custom" icon="color-palette" title={t('customOrder')} sub={t('customOrderSub')} />
            <TypeCard value="bulk" icon="business" title={t('bulkOrder')} sub={t('bulkOrderSub')} />
          </View>

          <Input label={t('quantity')} value={quantity} onChangeText={setQuantity} keyboardType="number-pad" />

          <Card style={{ gap: SP.sm, alignItems: 'center' }}>
            <Txt variant="h3" style={{ alignSelf: 'flex-start' }}>{t('whatDoYouNeed')}</Txt>
            <MicButton onRecorded={onRecorded} busy={transcribing} size={64} />
            <View style={{ alignSelf: 'stretch' }}>
              <Input value={description} onChangeText={setDescription} placeholder={t('describeNeed')} multiline />
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: SP.md }}>
            <View style={{ flex: 1 }}>
              <Input label={t('budget')} value={budget} onChangeText={setBudget} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label={t('neededBy')} value={neededBy} onChangeText={setNeededBy} placeholder="15 Dec" />
            </View>
          </View>

          <Button title={t('sendRequest')} icon="send" size="lg" loading={sending} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 64, height: 64, borderRadius: R.sm, backgroundColor: '#F3E8DA' },
  type: { flex: 1, alignItems: 'center', gap: 4, padding: SP.md, borderRadius: R.lg, borderWidth: 2, borderColor: C.border, backgroundColor: C.card },
  typeActive: { borderColor: C.primary, backgroundColor: C.primarySoft },
});
