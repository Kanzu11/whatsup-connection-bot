import { env } from '../config/env';

interface WhatsAppSendResponse {
  messages?: Array<{ id?: string }>;
  error?: { message?: string; code?: number; type?: string };
}

interface WhatsAppMediaMetaResponse {
  url?: string;
  mime_type?: string;
  error?: { message?: string; code?: number };
}

function getGraphBaseUrl(): string {
  const version = env.WHATSAPP_API_VERSION.replace(/^\/+|\/+$/g, '');
  return `https://graph.facebook.com/${version}`;
}

function requireWhatsAppCredentials(): void {
  if (!env.WHATSAPP_ACCESS_TOKEN) {
    throw new Error('WHATSAPP_ACCESS_TOKEN is not configured.');
  }
  if (!env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error('WHATSAPP_PHONE_NUMBER_ID is not configured.');
  }
}

function normalizeRecipient(phoneNumber: string): string {
  const cleaned = phoneNumber.replace(/[^\d]/g, '');
  return cleaned || phoneNumber.trim();
}

export async function sendWhatsAppText(to: string, text: string): Promise<string | null> {
  requireWhatsAppCredentials();

  const endpoint = `${getGraphBaseUrl()}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizeRecipient(to),
      type: 'text',
      text: {
        preview_url: false,
        body: text,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as WhatsAppSendResponse;

  if (!response.ok) {
    const details = data.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`WhatsApp send failed: ${details}`);
  }

  return data.messages?.[0]?.id ?? null;
}

export async function downloadWhatsAppMedia(
  mediaId: string
): Promise<{ buffer: Buffer; mimeType: string }> {
  if (!env.WHATSAPP_ACCESS_TOKEN) {
    throw new Error('WHATSAPP_ACCESS_TOKEN is not configured.');
  }

  const metaUrl = `${getGraphBaseUrl()}/${encodeURIComponent(mediaId)}`;
  const metaResponse = await fetch(metaUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
    },
  });

  const meta = (await metaResponse.json().catch(() => ({}))) as WhatsAppMediaMetaResponse;

  if (!metaResponse.ok || !meta.url) {
    const details = meta.error?.message ?? `HTTP ${metaResponse.status}`;
    throw new Error(`WhatsApp media lookup failed for ${mediaId}: ${details}`);
  }

  const fileResponse = await fetch(meta.url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
    },
  });

  if (!fileResponse.ok) {
    throw new Error(`WhatsApp media download failed: HTTP ${fileResponse.status}`);
  }

  const arrayBuffer = await fileResponse.arrayBuffer();
  const mimeType = meta.mime_type?.split(';')[0]?.trim() || 'audio/ogg';

  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType,
  };
}
