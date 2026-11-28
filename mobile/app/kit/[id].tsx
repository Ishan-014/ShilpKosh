import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Chip, ErrorView, Header, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api, media } from '@/lib/api';
import { useSession } from '@/lib/session';
import { shareImage } from '@/lib/share';
import type { CertificateInfo, Lang, Product } from '@/lib/types';

/** Artisan's trust + marketing hub for one product: certificate/QR and share-ready posters. */
export default function KitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, pick, lang } = useSession();
  const router = useRouter();
  const [p, setP] = useState<Product | null>(null);
  const [cert, setCert] = useState<CertificateInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kitLang, setKitLang] = useState<Lang>(lang);
  const [making, setMaking] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const prod = await api.product(id);
        setP(prod);
        if (prod.status === 'published') setCert(await api.certificate(id));
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [id]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!p) return <Screen><Loading /></Screen>;

  const make = async () => {
    setMaking(true);
    try {
      const { kit } = await api.makeKit(p.id, kitLang);
      setP({ ...p, kit });
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setMaking(false);
    }
  };

  const share = async (key: 'post' | 'story' | 'poster') => {
    if (!p.kit) return;
    setSharing(key);
    try {
      await shareImage(p.kit[key], `shilpkosh-${p.id}-${key}.jpg`);
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setSharing(null);
    }
  };

  const posters: { key: 'post' | 'story' | 'poster'; label: string; ratio: number }[] = [
    { key: 'post', label: t('kitPost'), ratio: 1080 / 1350 },
    { key: 'story', label: t('kitStory'), ratio: 1080 / 1920 },
    { key: 'poster', label: t('kitPoster'), ratio: 1240 / 1754 },
  ];

  return (
    <Screen>
      <Header title={t('marketingKit')} subtitle={pick(p.title)} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }}>
        {p.status !== 'published' ? (
          <Card>
            <Txt>{t('publishFirst')}</Txt>
          </Card>
        ) : (
          <>
            {/* Certificate */}
            {cert && (
              <Card style={{ gap: SP.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.sm }}>
                  <Ionicons name="shield-checkmark" size={24} color={C.green} />
                  <Txt variant="h3" style={{ flex: 1 }}>{t('certificate')}</Txt>
                </View>
                <Txt variant="small">{t('certificateSub')}</Txt>
                <View style={{ flexDirection: 'row', gap: SP.lg, alignItems: 'center' }}>
                  <Image source={{ uri: media(cert.qrUrl) }} style={styles.qr} contentFit="contain" />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.certId}>{cert.certificate.id}</Text>
                    <Text style={styles.meta}>{cert.certificate.artisanName}</Text>
                    <Text style={styles.meta}>{cert.certificate.craft}</Text>
                    {cert.certificate.origin ? <Text style={styles.meta}>{cert.certificate.origin}</Text> : null}
                    <Text style={styles.meta}>
                      {t('issuedOn', { date: new Date(cert.certificate.issuedAt).toLocaleDateString('en-IN') })}
                    </Text>
                  </View>
                </View>
                {cert.certificate.giCraft && (
                  <View style={styles.gi}>
                    <Ionicons name="ribbon" size={16} color="#92400E" />
                    <Text style={{ color: '#92400E', flex: 1, fontWeight: '600' }}>{t('giTradition', { gi: cert.certificate.giCraft })}</Text>
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: SP.sm }}>
                  <Button style={{ flex: 1 }} size="sm" variant="secondary" icon="open-outline" title={t('verifyOnline')} onPress={() => WebBrowser.openBrowserAsync(cert.verifyUrl)} />
                  <Button
                    style={{ flex: 1 }}
                    size="sm"
                    variant="secondary"
                    icon="link"
                    title={t('shareLink')}
                    onPress={() => Share.share({ message: `${pick(p.title)} — ${cert.productUrl}` })}
                  />
                </View>
              </Card>
            )}

            {/* Posters */}
            <Card style={{ gap: SP.md }}>
              <Txt variant="h3">{t('marketingKit')}</Txt>
              <Txt variant="small">{t('marketingKitSub')}</Txt>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Txt variant="small" style={{ fontWeight: '700' }}>{t('language')}:</Txt>
                <Chip label="हिन्दी" active={kitLang === 'hi'} onPress={() => setKitLang('hi')} />
                <Chip label="English" active={kitLang === 'en'} onPress={() => setKitLang('en')} />
              </View>
              <Button
                title={making ? t('preparing') : p.kit ? t('regenerate') : t('generateKit')}
                icon="images"
                loading={making}
                variant={p.kit ? 'ghost' : 'primary'}
                onPress={make}
              />
              {p.kit && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.md }}>
                  {posters.map((k) => (
                    <View key={k.key} style={{ width: 170, gap: 8 }}>
                      <Pressable onPress={() => WebBrowser.openBrowserAsync(media(p.kit![k.key])!)}>
                        <Image source={{ uri: media(p.kit![k.key]) }} style={[styles.poster, { aspectRatio: k.ratio }]} contentFit="cover" transition={200} />
                      </Pressable>
                      <Text style={{ fontWeight: '700', color: C.text }}>{k.label}</Text>
                      <Button size="sm" icon="share-social" title={t('shareImage')} loading={sharing === k.key} onPress={() => share(k.key)} />
                    </View>
                  ))}
                </ScrollView>
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  qr: { width: 130, height: 130, borderRadius: R.sm, backgroundColor: '#fff' },
  certId: { fontWeight: '900', fontSize: 16, color: C.text, letterSpacing: 0.5 },
  meta: { color: C.muted, fontSize: 13 },
  gi: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: C.accentSoft, padding: SP.md, borderRadius: R.md },
  poster: { width: '100%', borderRadius: R.sm, backgroundColor: '#F3E8DA' },
});
