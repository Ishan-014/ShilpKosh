import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type AudioPlayer,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useState } from 'react';
import { api, media } from './api';
import type { Lang } from './types';

// ── Recording ────────────────────────────────────────────────────────────────

export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);

  const start = useCallback(async (): Promise<boolean> => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return false;
    await stopSpeaking();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    return true;
  }, [recorder]);

  /** Stops and returns the file uri (or null if nothing useful was recorded). */
  const stop = useCallback(async (): Promise<string | null> => {
    if (!recorder.isRecording) return null;
    const duration = recorder.currentTime;
    await recorder.stop();
    // Switch back so playback uses the loud speaker on iOS.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (duration < 0.6) return null;
    return recorder.uri;
  }, [recorder]);

  return { start, stop, isRecording: state.isRecording, seconds: Math.floor((state.durationMillis ?? 0) / 1000) };
}

// ── Speaking (server TTS with on-device fallback) ────────────────────────────

let player: AudioPlayer | null = null;
let activeId: string | null = null;
let serverTts: boolean | null = null; // learned from /health
const listeners = new Set<(id: string | null) => void>();
const setActive = (id: string | null) => {
  activeId = id;
  listeners.forEach((l) => l(id));
};

export function setServerTts(available: boolean) {
  serverTts = available;
}

export async function stopSpeaking() {
  try {
    player?.pause();
  } catch {}
  await Speech.stop().catch(() => {});
  setActive(null);
}

function speakOnDevice(text: string, lang: Lang, id: string) {
  Speech.speak(text, {
    language: lang === 'hi' ? 'hi-IN' : 'en-IN',
    rate: 0.95,
    onDone: () => {
      if (activeId === id) setActive(null);
    },
    onStopped: () => {
      if (activeId === id) setActive(null);
    },
    onError: () => {
      if (activeId === id) setActive(null);
    },
  });
}

/** Reads `text` aloud. `id` lets UIs show which item is speaking. */
export async function speak(text: string, lang: Lang, id = 'default') {
  await stopSpeaking();
  if (!text.trim()) return;
  setActive(id);
  if (serverTts !== false) {
    try {
      const { url } = await api.speak(text, lang);
      if (activeId !== id) return; // cancelled while loading
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!player) {
        player = createAudioPlayer(media(url)!);
        player.addListener('playbackStatusUpdate', (s) => {
          if (s.didJustFinish) setActive(null);
        });
      } else {
        player.replace(media(url)!);
      }
      player.play();
      return;
    } catch {
      // fall through to on-device voice
    }
  }
  speakOnDevice(text, lang, id);
}

export function useSpeaking() {
  const [id, setId] = useState<string | null>(activeId);
  useEffect(() => {
    listeners.add(setId);
    return () => {
      listeners.delete(setId);
    };
  }, []);
  return id;
}
