import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { useVoiceRecorder } from '@/lib/voice';

/**
 * Big voice button. Works two ways (both familiar to WhatsApp users):
 *  • press-and-hold → release to send
 *  • quick tap → keeps recording → tap again to send
 */
export function MicButton({
  onRecorded,
  busy,
  size = 84,
  showHint = true,
}: {
  onRecorded: (uri: string) => void;
  busy?: boolean;
  size?: number;
  showHint?: boolean;
}) {
  const { t } = useSession();
  const { start, stop, isRecording, seconds } = useVoiceRecorder();
  const pressedAt = useRef(0);
  const latched = useRef(false);
  const starting = useRef<Promise<boolean> | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isRecording) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [isRecording, pulse]);

  const finish = async () => {
    latched.current = false;
    if (starting.current) await starting.current;
    starting.current = null;
    const uri = await stop();
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (uri) onRecorded(uri);
  };

  const onPressIn = async () => {
    if (busy) return;
    if (latched.current) return; // second tap handled in onPressOut
    pressedAt.current = Date.now();
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    starting.current = start();
    const ok = await starting.current;
    if (!ok) {
      starting.current = null;
      Alert.alert(t('micPermission'));
    }
  };

  const onPressOut = async () => {
    if (busy) return;
    if (latched.current) return finish();
    const held = Date.now() - pressedAt.current;
    if (held < 450) {
      latched.current = true; // tap mode: keep recording until the next tap
      return;
    }
    await finish();
  };

  const ring = {
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
  };

  const hint = busy
    ? t('understanding')
    : isRecording
      ? `${latched.current ? t('tapToStop') : t('listening')} · 0:${String(seconds).padStart(2, '0')}`
      : t('holdToSpeak');

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View style={{ width: size * 1.8, height: size * 1.8, alignItems: 'center', justifyContent: 'center' }}>
        {isRecording && (
          <Animated.View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }, ring]} />
        )}
        <Pressable
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          accessibilityLabel={t('holdToSpeak')}
          style={[
            styles.btn,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: isRecording ? C.red : C.primary },
          ]}>
          {busy ? (
            <ActivityIndicator color={C.white} size="large" />
          ) : (
            <Ionicons name={isRecording ? 'stop' : 'mic'} size={size * 0.45} color={C.white} />
          )}
        </Pressable>
      </View>
      {showHint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.primary,
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  ring: { position: 'absolute', backgroundColor: C.red },
  hint: { color: C.muted, fontWeight: '600', fontSize: 14, marginTop: -14 },
});
