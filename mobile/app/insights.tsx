import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, ErrorView, Header, Loading, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { formatINR, useSession } from '@/lib/session';
import type { Insights } from '@/lib/types';
import { speak, stopSpeaking, useSpeaking } from '@/lib/voice';

export default function InsightsScreen() {
  const { t, pick, lang } = useSession();
  const router = useRouter();
  const speakingId = useSpeaking();
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    api.insights(false, lang).then(setData).catch((e) => setError((e as Error).message));
    return () => {
      stopSpeaking();
    };
  }, [lang]);

  if (error) return <Screen><ErrorView message={error} /></Screen>;
  if (!data) return <Screen><Loading /></Screen>;

  const askAi = async () => {
    setAsking(true);
    try {
      const d = await api.insights(true, lang);
      setData(d);
      if (d.advice) speak(d.advice, lang, 'advice');
      else Alert.alert(t('aiOff'));
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setAsking(false);
    }
  };

  return (
    <Screen>
      <Header title={t('insights')} subtitle={t('insightsSub')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: SP.lg, paddingTop: 0, gap: SP.lg, paddingBottom: 60 }}>
        {/* AI plan */}
        <Card style={{ gap: SP.md, backgroundColor: C.indigoSoft, shadowOpacity: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.sm }}>
            <Ionicons name="sparkles" size={20} color={C.indigo} />
            <Txt variant="h3" style={{ flex: 1, color: C.indigo }}>{t('aiAdvice')}</Txt>
            {data.advice && (
              <Pressable hitSlop={8} onPress={() => (speakingId === 'advice' ? stopSpeaking() : speak(data.advice!, lang, 'advice'))}>
                <Ionicons name={speakingId === 'advice' ? 'stop-circle' : 'volume-high'} size={24} color={C.indigo} />
              </Pressable>
            )}
          </View>
          {data.advice ? (
            <Text style={{ color: C.text, lineHeight: 23, fontSize: 15 }}>{data.advice}</Text>
          ) : (
            <Button title={t('getAiAdvice')} icon="sparkles" variant="dark" loading={asking} onPress={askAi} />
          )}
        </Card>

        {/* Festivals */}
        <View style={{ gap: SP.sm }}>
          <Txt variant="label">{t('upcoming')}</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SP.md }}>
            {data.festivals.map((f) => (
              <View key={f.date + f.name.en} style={[styles.fest, f.matchesMe && styles.festMatch]}>
                <Text style={styles.festDays}>{t('daysLeft', { n: f.daysLeft })}</Text>
                <Text style={styles.festName}>{pick(f.name)}</Text>
                <Text style={styles.festDate}>
                  {new Date(`${f.date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  {f.approx ? ` · ${t('approx')}` : ''}
                </Text>
                {f.matchesMe && <Badge label={t('fitsYou')} tone="green" />}
                <Text style={styles.festIdea} numberOfLines={4}>{pick(f.idea)}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Tips */}
        <View style={{ gap: SP.sm }}>
          <Txt variant="label">{t('tipsForYou')}</Txt>
          {data.tips.map((tip, i) => (
            <Card key={i} onPress={tip.productId ? () => router.push(`/listing/${tip.productId}`) : undefined} style={{ flexDirection: 'row', gap: SP.md, padding: SP.md }}>
              <Ionicons
                name={
                  tip.kind === 'festival' ? 'calendar' : tip.kind === 'pricing' ? 'pricetag' : tip.kind === 'requests' ? 'construct' : tip.kind === 'setup' ? 'settings' : 'bulb'
                }
                size={20}
                color={C.primary}
              />
              <Text style={{ flex: 1, color: C.text, lineHeight: 21 }}>{pick(tip.text)}</Text>
            </Card>
          ))}
        </View>

        {/* Trending */}
        {data.trending.length > 0 && (
          <View style={{ gap: SP.sm }}>
            <Txt variant="label">{t('trendingNow')}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.trending.map((c, i) => (
                <Badge key={c.category} label={`${i + 1}. ${t(`cat_${c.category}`)}`} tone={i === 0 ? 'amber' : 'neutral'} />
              ))}
            </View>
          </View>
        )}

        {/* My products */}
        {data.myProducts.length > 0 && (
          <View style={{ gap: SP.sm }}>
            <Txt variant="label">{t('yourProducts')}</Txt>
            {data.myProducts.map((p) => (
              <Card key={p.id} onPress={() => router.push(`/listing/${p.id}`)} style={{ gap: 6, padding: SP.md }}>
                <Text style={{ fontWeight: '700', color: C.text }} numberOfLines={1}>{pick(p.title)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SP.md, flexWrap: 'wrap' }}>
                  <Text style={styles.stat}>👁 {p.views}</Text>
                  <Text style={styles.stat}>♥ {p.likes}</Text>
                  <Text style={styles.stat}>🧾 {p.orders}</Text>
                  <Text style={styles.stat}>{formatINR(p.price)}</Text>
                  <Badge
                    label={t(`price_${p.pricePosition}`)}
                    tone={p.pricePosition === 'low' ? 'red' : p.pricePosition === 'high' ? 'amber' : p.pricePosition === 'fair' ? 'green' : 'neutral'}
                  />
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fest: { width: 190, backgroundColor: C.card, borderRadius: R.lg, padding: SP.md, gap: 4, borderWidth: 1.5, borderColor: C.border },
  festMatch: { borderColor: C.green },
  festDays: { color: C.primary, fontWeight: '900', fontSize: 22 },
  festName: { color: C.text, fontWeight: '800', fontSize: 16 },
  festDate: { color: C.muted, fontSize: 12 },
  festIdea: { color: C.text, fontSize: 13, lineHeight: 18, marginTop: 4 },
  stat: { color: C.muted, fontWeight: '600' },
});
