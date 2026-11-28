import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Avatar } from './Avatar';
import { Badge, Button, Card, Chip, Header, Input, Screen, Txt } from './ui';
import { C, SP } from '@/constants/theme';
import { API_URL, api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Health } from '@/lib/types';

export function ProfileScreen({ showBack }: { showBack?: boolean }) {
  const { t, user, lang, setLang, updateUser, signOut } = useSession();
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [craft, setCraft] = useState(user?.craft ?? '');
  const [region, setRegion] = useState(user?.region ?? '');
  const [upiId, setUpiId] = useState(user?.upiId ?? '');
  const [saving, setSaving] = useState(false);
  const [health, setHealth] = useState<Health | null | false>(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(false));
  }, []);

  if (!user) return null;
  const vendor = user.role === 'vendor';

  const save = async () => {
    setSaving(true);
    try {
      const u = await api.updateMe({
        name: name.trim() || user.name,
        phone: phone.trim() || undefined,
        ...(vendor ? { craft: craft.trim(), region: region.trim(), upiId: upiId.trim() } : {}),
      });
      updateUser(u);
      Alert.alert('✓', t('saved'));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    await signOut();
    router.replace('/welcome');
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={t('profile')} onBack={showBack ? () => router.back() : undefined} />
        <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md }}>
            <Avatar name={user.name} size={56} />
            <View style={{ flex: 1 }}>
              <Txt variant="h3">{user.name}</Txt>
              <Txt variant="small">{vendor ? [user.craft, user.region].filter(Boolean).join(' · ') : t('iAmBuyer')}</Txt>
            </View>
            {vendor && (
              <Button size="sm" variant="secondary" title={t('view')} onPress={() => router.push(`/artisan/${user.id}`)} />
            )}
          </Card>

          <View style={{ gap: 8 }}>
            <Txt variant="label">{t('language')}</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="हिन्दी" active={lang === 'hi'} onPress={() => setLang('hi')} />
              <Chip label="English" active={lang === 'en'} onPress={() => setLang('en')} />
            </View>
          </View>

          <Input label={t('yourName')} value={name} onChangeText={setName} />
          <Input label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          {vendor && (
            <>
              <Input label={t('yourCraft')} value={craft} onChangeText={setCraft} />
              <Input label={t('yourRegion')} value={region} onChangeText={setRegion} />
              <View style={{ gap: 4 }}>
                <Input label={t('upiId')} value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="name@okaxis" />
                <Txt variant="small">{t('upiHint')}</Txt>
              </View>
            </>
          )}
          <Button title={t('save')} icon="save" loading={saving} onPress={save} />

          <Card style={{ gap: 8 }}>
            <Txt variant="label">{t('serverStatus')}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Ionicons
                name={health ? 'cloud-done' : 'cloud-offline'}
                size={18}
                color={health ? C.green : health === false ? C.red : C.muted}
              />
              <Text style={{ color: C.text, fontWeight: '600' }}>
                {health ? t('connected') : health === false ? t('notConnected') : '…'}
              </Text>
              {health && <Badge label={health.ai ? t('aiOn') : t('aiOff')} tone={health.ai ? 'green' : 'amber'} />}
            </View>
            <Txt variant="small">{API_URL}</Txt>
            {health && <Txt variant="small">BG: {health.bgProviders.join(' → ') || '—'}</Txt>}
          </Card>

          <Button title={t('switchAccount')} icon="log-out-outline" variant="ghost" onPress={logout} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
