import dotenv from 'dotenv';
import path from 'path';

// Load backend/.env explicitly regardless of cwd; fall back to default dotenv lookup
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });
dotenv.config();

const port = Number.parseInt(process.env.PORT ?? '4000', 10);

export const env = {
  PORT: Number.isNaN(port) ? 4000 : port,
  FRONTEND_URL: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN ?? '',
  WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN ?? '',
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID ?? '',
  WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION ?? 'v21.0',
  AI_API_URL:
    process.env.AI_API_URL ??
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  AI_API_KEY: process.env.AI_API_KEY || process.env.GEMINI_API_KEY || '',
  AI_MODEL: process.env.AI_MODEL ?? 'gemini-2.5-flash',
  WHISPER_API_URL:
    process.env.WHISPER_API_URL ?? 'https://api.groq.com/openai/v1/audio/transcriptions',
  WHISPER_API_KEY: process.env.WHISPER_API_KEY ?? '',
  WHISPER_MODEL: process.env.WHISPER_MODEL ?? 'whisper-large-v3-turbo',
};

if (!env.DATABASE_URL) {
  console.warn(
    '[env] WARNING: DATABASE_URL is not set. Add it to backend/.env before making database queries.'
  );
}

export function getAllowedOrigins(): string[] | true {
  const raw = env.FRONTEND_URL.trim();
  if (!raw || raw === '*') {
    return true;
  }
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
