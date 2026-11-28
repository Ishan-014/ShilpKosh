import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, '..');

function str(name: string, fallback = ''): string {
  const v = process.env[name];
  return v === undefined || v.trim() === '' ? fallback : v.trim();
}

export const config = {
  port: Number(str('PORT', '4000')),

  openai: {
    apiKey: str('OPENAI_API_KEY'),
    /** Main model: agents, listing writer, vision. Must support Responses API tools + images + structured output. */
    model: str('OPENAI_MODEL', 'gpt-6.1-terra'),
    /** Cheaper model for small jobs (profile extraction, captions). */
    fastModel: str('OPENAI_FAST_MODEL', 'gpt-6-luna'),
    reasoningEffort: str('OPENAI_REASONING_EFFORT', 'low'),
    transcribeModel: str('OPENAI_TRANSCRIBE_MODEL', 'gpt-transcribe'),
    ttsModel: str('OPENAI_TTS_MODEL', 'gpt-4o-mini-tts'),
    ttsVoice: str('OPENAI_TTS_VOICE', 'marin'),
  },

  images: {
    /** auto | photoroom | removebg | local | none */
    bgProvider: str('BG_REMOVAL_PROVIDER', 'auto'),
    photoroomKey: str('PHOTOROOM_API_KEY'),
    removeBgKey: str('REMOVE_BG_API_KEY'),
    studioBackground: str('STUDIO_BACKGROUND', '#FFFFFF'),
  },

  /** Base URL printed in QR codes / share links. Empty = use the address the phone called us on. */
  publicBaseUrl: str('PUBLIC_BASE_URL').replace(/\/$/, ''),
  /** Secret for signing authenticity certificates. Auto-generated into data/cert.secret when empty. */
  certSecret: str('CERT_SECRET'),

  razorpay: {
    keyId: str('RAZORPAY_KEY_ID'),
    keySecret: str('RAZORPAY_KEY_SECRET'),
  },

  paths: {
    data: path.join(ROOT_DIR, 'data'),
    uploads: path.join(ROOT_DIR, 'uploads'),
  },
};

export const hasOpenAI = () => config.openai.apiKey.length > 0;
