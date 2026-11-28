import crypto from 'node:crypto';
import { toFile } from 'openai';
import { config } from '../config.js';
import { openai } from '../lib/openai.js';
import { fileExists, saveFile } from '../lib/storage.js';
import type { Lang } from '../types.js';

/** Craft vocabulary helps the transcriber with words it may otherwise mishear. */
const CRAFT_KEYWORDS = [
  'मधुबनी', 'वारली', 'चन्नपटना', 'ढोकरा', 'पश्मीना', 'बनारसी', 'चिकनकारी', 'कांथा', 'पट्टचित्र', 'ब्लॉक प्रिंट',
  'टेराकोटा', 'बांधनी', 'कलमकारी', 'गोंड', 'फुलकारी', 'ShilpKosh', 'UPI',
];

export async function transcribe(audio: Buffer, filename: string, language?: Lang): Promise<string> {
  const ai = openai();
  const file = await toFile(audio, filename);
  const base = { file, model: config.openai.transcribeModel };
  try {
    const res = await ai.audio.transcriptions.create({
      ...base,
      ...(language ? { language } : {}),
      keywords: CRAFT_KEYWORDS,
    });
    return res.text.trim();
  } catch (err) {
    // Older models don't know `keywords`; retry with the minimal request.
    const status = (err as { status?: number }).status;
    if (status !== 400) throw err;
    const res = await ai.audio.transcriptions.create({ ...base, file: await toFile(audio, filename) });
    return res.text.trim();
  }
}

/**
 * Text-to-speech, cached on disk by content hash. Returns a `/uploads/tts/...mp3` URL.
 */
export async function speak(text: string, language: Lang): Promise<string> {
  const clean = text.slice(0, 4000);
  const hash = crypto
    .createHash('sha1')
    .update(`${config.openai.ttsModel}|${config.openai.ttsVoice}|${language}|${clean}`)
    .digest('hex')
    .slice(0, 20);
  if (fileExists('tts', `${hash}.mp3`)) return `/uploads/tts/${hash}.mp3`;

  const res = await openai().audio.speech.create({
    model: config.openai.ttsModel,
    voice: config.openai.ttsVoice,
    input: clean,
    response_format: 'mp3',
    ...(config.openai.ttsModel.startsWith('tts-1')
      ? {}
      : {
          instructions:
            language === 'hi'
              ? 'Speak in natural, warm Indian Hindi, like a friendly shopkeeper helping a village artisan. Moderate pace.'
              : 'Speak in warm Indian English, friendly and clear. Moderate pace.',
        }),
  });
  return saveFile('tts', Buffer.from(await res.arrayBuffer()), 'mp3', hash);
}
