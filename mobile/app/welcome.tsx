import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen, Txt } from '@/components/ui';
import { C, R, SP, shadow } from '@/constants/theme';
import { useSession } from '@/lib/session';
import type { Lang } from '@/lib/types';

export default function Welcome() {
  const { t, lang, setLang } = useSession();
  const router = useRouter();

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: SP.xl, gap: SP.xl, paddingBottom: 48 }}>
        <LinearGradient colors={[C.primary, '#EA580C', C.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Text style={styles.logoMark}>🪔</Text>
          <Text style={styles.logo}>{lang === 'hi' ? 'शिल्पकोश' : 'ShilpKosh'}</Text>
          <Text style={styles.tag}>{t('tagline')}</Text>
        </LinearGradient>

        <View style={{ gap: SP.md }}>
          <Txt variant="label">{t('chooseLanguage')}</Txt>
          <View style={{ flexDirection: 'row', gap: SP.md }}>
            {(
              [
                ['hi', 'हिन्दी', 'Hindi'],
                ['en', 'English', 'अंग्रेज़ी'],
              ] as [Lang, string, string][]
            ).map(([code, label, sub]) => (
              <Pressable key={code} onPress={() => setLang(code)} style={[styles.lang, lang === code && styles.langActive]}>
                <Text style={[styles.langText, lang === code && { color: C.primary }]}>{label}</Text>
                <Text style={styles.langSub}>{sub}</Text>
                {lang === code && (
                  <Ionicons name="checkmark-circle" size={22} color={C.primary} style={{ position: 'absolute', top: 10, right: 10 }} />
                )}
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ gap: SP.md }}>
          <Txt variant="label">{t('whoAreYou')}</Txt>
          <RoleCard
            icon="color-palette"
            title={t('iAmArtisan')}
            sub={t('iAmArtisanSub')}
            color={C.primary}
            onPress={() => router.push('/onboarding/vendor')}
          />
          <RoleCard
            icon="bag-handle"
            title={t('iAmBuyer')}
            sub={t('iAmBuyerSub')}
            color={C.indigo}
            onPress={() => router.push('/onboarding/buyer')}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

function RoleCard({
  icon,
  title,
  sub,
  color,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  sub: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.role, { opacity: pressed ? 0.9 : 1 }]}>
      <View style={[styles.roleIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={28} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="h3">{title}</Txt>
        <Txt variant="small">{sub}</Txt>
      </View>
      <Ionicons name="chevron-forward" size={22} color={C.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: R.xl, padding: SP.xl, paddingVertical: 36, alignItems: 'center', gap: 6 },
  logoMark: { fontSize: 46 },
  logo: { color: '#fff', fontSize: 38, fontWeight: '900', letterSpacing: 0.5 },
  tag: { color: 'rgba(255,255,255,0.92)', fontSize: 15, fontWeight: '600', textAlign: 'center' },
  lang: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: R.lg,
    paddingVertical: 22,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: C.border,
  },
  langActive: { borderColor: C.primary, backgroundColor: C.primarySoft },
  langText: { fontSize: 24, fontWeight: '800', color: C.text },
  langSub: { color: C.muted, marginTop: 2 },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.lg,
    backgroundColor: C.card,
    borderRadius: R.lg,
    padding: SP.lg,
    ...shadow,
  },
  roleIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
