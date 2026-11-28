import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MicButton } from '@/components/MicButton';
import { Chip, Screen, Txt } from '@/components/ui';
import { C, R, SP } from '@/constants/theme';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { AgentReply, ClientAction } from '@/lib/types';
import { speak, stopSpeaking, useSpeaking } from '@/lib/voice';

interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  steps?: AgentReply['steps'];
  greeting?: boolean;
}

export default function Sahayak() {
  const { t, lang, pick } = useSession();
  const router = useRouter();
  const speakingId = useSpeaking();
  const [messages, setMessages] = useState<Msg[]>([{ id: 'hello', role: 'assistant', content: t('sahayakHello'), greeting: true }]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const listRef = useRef<FlatList<Msg>>(null);

  const runActions = (actions: ClientAction[]) => {
    for (const a of actions) {
      if (a.type === 'share') Share.share({ message: a.text });
      else if (a.type === 'open_product') router.push(`/listing/${a.productId}`);
      else if (a.type === 'open_kit') router.push(`/kit/${a.productId}`);
      else if (a.type === 'open_screen') {
        const route = {
          new_listing: '/listing/new',
          products: '/shop',
          orders: '/vendor/orders',
          dashboard: '/home',
          reels: '/reels',
          profile: '/profile',
          requests: '/requests',
          insights: '/insights',
        }[a.screen];
        if (route) router.push(route);
      }
    }
  };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || thinking) return;
    setInput('');
    stopSpeaking();
    const userMsg: Msg = { id: `u${Date.now()}`, role: 'user', content };
    const next = [...messages, userMsg];
    setMessages(next);
    setThinking(true);
    try {
      const history = next.filter((m) => !m.greeting).map(({ role, content: c }) => ({ role, content: c }));
      const res = await api.agent(history, lang);
      const reply: Msg = { id: `a${Date.now()}`, role: 'assistant', content: res.reply, steps: res.steps };
      setMessages((m) => [...m, reply]);
      if (autoSpeak) speak(res.reply, lang, reply.id);
      // Let the reply render (and start speaking) before navigating/sharing.
      setTimeout(() => runActions(res.actions), 600);
    } catch (e) {
      setMessages((m) => [...m, { id: `e${Date.now()}`, role: 'assistant', content: `⚠️ ${(e as Error).message}` }]);
    } finally {
      setThinking(false);
    }
  };

  const onRecorded = async (uri: string) => {
    setTranscribing(true);
    try {
      const { text } = await api.transcribe(uri, lang);
      if (text) await send(text);
    } catch (e) {
      Alert.alert(t('somethingWrong'), (e as Error).message);
    } finally {
      setTranscribing(false);
    }
  };

  const suggestions = [t('suggestEarnings'), t('suggestOrders'), t('suggestCaption'), t('suggestNew')];

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <View style={styles.headIcon}>
            <Ionicons name="sparkles" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="h2">{t('sahayakTitle')}</Txt>
            <Txt variant="small">{t('sahayakSub')}</Txt>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Switch value={autoSpeak} onValueChange={setAutoSpeak} trackColor={{ true: C.primary }} />
            <Ionicons name={autoSpeak ? 'volume-high' : 'volume-mute'} size={14} color={C.muted} />
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: SP.lg, gap: SP.md }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item: m }) => (
            <View style={[styles.bubbleRow, m.role === 'user' && { justifyContent: 'flex-end' }]}>
              <View style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.botBubble]}>
                <Text style={[styles.bubbleText, m.role === 'user' && { color: '#fff' }]}>{m.content}</Text>
                {m.steps && m.steps.length > 0 && (
                  <View style={styles.steps}>
                    {m.steps.map((s, i) => (
                      <View key={i} style={styles.step}>
                        <Ionicons name="checkmark-circle" size={14} color={C.green} />
                        <Text style={styles.stepText}>{pick(s.label)}</Text>
                      </View>
                    ))}
                  </View>
                )}
                {m.role === 'assistant' && !m.content.startsWith('⚠️') && (
                  <Pressable
                    hitSlop={8}
                    onPress={() => (speakingId === m.id ? stopSpeaking() : speak(m.content, lang, m.id))}
                    style={styles.speakBtn}>
                    <Ionicons name={speakingId === m.id ? 'stop-circle' : 'volume-medium'} size={18} color={C.primary} />
                  </Pressable>
                )}
              </View>
            </View>
          )}
          ListFooterComponent={
            thinking ? (
              <View style={[styles.bubble, styles.botBubble, { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: SP.md }]}>
                <ActivityIndicator color={C.primary} />
                <Text style={{ color: C.muted }}>{t('sahayakTyping')}</Text>
              </View>
            ) : undefined
          }
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: SP.lg, paddingBottom: SP.sm }}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} onPress={() => send(s)} />
          ))}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={t('typeMessage')}
            placeholderTextColor="#B7A595"
            style={styles.input}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
          />
          {input.trim() ? (
            <Pressable onPress={() => send(input)} style={styles.sendBtn}>
              <Ionicons name="send" size={20} color="#fff" />
            </Pressable>
          ) : (
            <View style={{ marginVertical: -38, marginRight: -18 }}>
              <MicButton onRecorded={onRecorded} busy={transcribing || thinking} size={56} showHint={false} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.md,
    paddingHorizontal: SP.lg,
    paddingVertical: SP.md,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.indigo, alignItems: 'center', justifyContent: 'center' },
  bubbleRow: { flexDirection: 'row' },
  bubble: { maxWidth: '86%', borderRadius: R.lg, padding: SP.md, paddingHorizontal: SP.lg },
  userBubble: { backgroundColor: C.primary, borderBottomRightRadius: 6 },
  botBubble: { backgroundColor: C.card, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: C.border },
  bubbleText: { fontSize: 16, lineHeight: 23, color: C.text },
  steps: { marginTop: SP.sm, gap: 4, borderTopWidth: 1, borderTopColor: C.border, paddingTop: SP.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepText: { color: C.muted, fontSize: 12, fontWeight: '600' },
  speakBtn: { position: 'absolute', right: -8, bottom: -8, backgroundColor: C.primarySoft, borderRadius: 14, padding: 5 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm,
    paddingHorizontal: SP.lg,
    paddingVertical: SP.md,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.card,
  },
  input: {
    flex: 1,
    backgroundColor: C.bg,
    borderRadius: R.pill,
    paddingHorizontal: SP.lg,
    paddingVertical: 12,
    fontSize: 16,
    color: C.text,
  },
  sendBtn: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
});
