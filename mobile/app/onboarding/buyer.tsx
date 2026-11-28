import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Card, Header, Input, Screen, Txt } from '@/components/ui';
import { C, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

export default function BuyerOnboarding() {
  const { t, lang, signIn } = useSession();
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim()) return Alert.alert(t('nameRequired'));
    setSaving(true);
    try {
      const user = await api.createUser({ role: 'buyer', name: name.trim(), phone: phone.trim() || undefined, language: lang });
      await signIn(user);
      router.replace('/feed');
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Header title={t('buyerOnboardTitle')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: SP.lg, gap: SP.lg }} keyboardShouldPersistTaps="handled">
        <Card style={{ flexDirection: 'row', gap: SP.md, alignItems: 'center' }}>
          <Ionicons name="sparkles" size={28} color={C.accent} />
          <Txt style={{ flex: 1 }}>{t('buyerOnboardHint')}</Txt>
        </Card>
        <Input label={t('yourName')} value={name} onChangeText={setName} />
        <Input label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <View style={{ height: SP.sm }} />
        <Button title={t('startExploring')} icon="sparkles" size="lg" loading={saving} onPress={submit} />
      </ScrollView>
    </Screen>
  );
}
