import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { MicButton } from '@/components/MicButton';
import { Button, Card, Header, Input, Screen, Txt } from '@/components/ui';
import { C, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Bilingual } from '@/lib/types';

export default function VendorOnboarding() {
  const { t, lang, signIn } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [name, setName] = useState('');
  const [craft, setCraft] = useState('');
  const [region, setRegion] = useState('');
  const [upiId, setUpiId] = useState('');
  const [bio, setBio] = useState<Bilingual | undefined>();

  const onRecorded = async (uri: string) => {
    setBusy(true);
    try {
      const r = await api.voiceProfile(uri, lang);
      setTranscript(r.transcript);
      if (r.profile.name) setName(r.profile.name);
      if (r.profile.craft) setCraft(r.profile.craft);
      if (r.profile.region) setRegion(r.profile.region);
      if (r.profile.bio?.en) setBio(r.profile.bio);
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!name.trim()) return Alert.alert(t('nameRequired'));
    setSaving(true);
    try {
      const user = await api.createUser({
        role: 'vendor',
        name: name.trim(),
        craft: craft.trim(),
        region: region.trim(),
        upiId: upiId.trim() || undefined,
        bio,
        language: lang,
      });
      await signIn(user);
      router.replace('/home');
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={t('vendorOnboardTitle')} onBack={() => router.back()} />
        <ScrollView contentContainerStyle={{ padding: SP.lg, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Card style={{ alignItems: 'center', gap: SP.sm }}>
            <Txt style={{ textAlign: 'center', fontWeight: '600' }}>{t('vendorOnboardHint')}</Txt>
            <Txt variant="small" style={{ textAlign: 'center', fontStyle: 'italic' }}>{t('vendorOnboardExample')}</Txt>
            <MicButton onRecorded={onRecorded} busy={busy} />
            {transcript ? (
              <View style={{ backgroundColor: C.bg, padding: SP.md, borderRadius: 12, alignSelf: 'stretch' }}>
                <Txt variant="small">“{transcript}”</Txt>
              </View>
            ) : null}
          </Card>

          <Input label={t('yourName')} value={name} onChangeText={setName} />
          <Input label={t('yourCraft')} value={craft} onChangeText={setCraft} />
          <Input label={t('yourRegion')} value={region} onChangeText={setRegion} />
          <View style={{ gap: 4 }}>
            <Input label={t('upiId')} value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="name@okaxis" />
            <Txt variant="small">{t('upiHint')}</Txt>
          </View>
          <Button title={t('startSelling')} icon="storefront" size="lg" loading={saving} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
