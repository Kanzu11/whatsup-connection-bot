import { env } from '../config/env';

interface WhisperResponse {
  text?: string;
  error?: { message?: string };
}

function getExtensionFromMimeType(mimeType: string): string {
  const normalized = mimeType.toLowerCase();
  if (normalized.includes('mpeg') || normalized.includes('mp3')) return 'mp3';
  if (normalized.includes('mp4') || normalized.includes('m4a')) return 'm4a';
  if (normalized.includes('wav')) return 'wav';
  if (normalized.includes('webm')) return 'webm';
  return 'ogg';
}

export async function transcribeAudio(buffer: Buffer, mimeType = 'audio/ogg'): Promise<string> {
  if (!env.WHISPER_API_KEY) {
    throw new Error('WHISPER_API_KEY is not configured.');
  }

  const ext = getExtensionFromMimeType(mimeType);
  const formData = new FormData();
  const audioBytes = new Uint8Array(buffer);
  const fileBlob = new Blob([audioBytes], { type: mimeType || 'audio/ogg' });

  formData.append('file', fileBlob, `voice.${ext}`);
  formData.append('model', env.WHISPER_MODEL);
  formData.append('response_format', 'json');

  const response = await fetch(env.WHISPER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHISPER_API_KEY}`,
    },
    body: formData,
  });

  const data = (await response.json().catch(() => ({}))) as WhisperResponse;

  if (!response.ok) {
    const details = data.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`Whisper transcription failed: ${details}`);
  }

  const transcript = data.text?.trim() ?? '';
  if (!transcript) {
    throw new Error('Whisper returned an empty transcript.');
  }

  return transcript;
}
