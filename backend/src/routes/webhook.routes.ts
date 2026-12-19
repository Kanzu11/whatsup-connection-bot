import { MediaType, Prisma } from '@prisma/client';
import { Router } from 'express';
import { env } from '../config/env';
import { getOrCreateAgentConfig, prisma } from '../lib/prisma';
import { emitNewMessage } from '../lib/socket';
import { generateAiReply, maybeUpdateContactMemory } from '../services/ai.service';
import { downloadWhatsAppMedia, sendWhatsAppText } from '../services/whatsapp.service';
import { transcribeAudio } from '../services/whisper.service';

interface WhatsAppWebhookContact {
  wa_id?: string;
  profile?: {
    name?: string;
  };
}

interface WhatsAppWebhookMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: {
    body?: string;
  };
  audio?: {
    id?: string;
    mime_type?: string;
    voice?: boolean;
  };
}

interface WhatsAppWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        contacts?: WhatsAppWebhookContact[];
        messages?: WhatsAppWebhookMessage[];
      };
    }>;
  }>;
}

const inFlightMessageIds = new Set<string>();

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

async function handleIncomingMessage(
  msg: WhatsAppWebhookMessage,
  contacts: WhatsAppWebhookContact[]
): Promise<void> {
  const waMessageId = msg.id?.trim();
  const phoneNumber = msg.from?.trim();

  if (!waMessageId || !phoneNumber) {
    return;
  }

  if (msg.type !== 'text' && msg.type !== 'audio') {
    console.log(`[webhook] Ignoring unsupported message type "${msg.type}" (${waMessageId})`);
    return;
  }

  if (inFlightMessageIds.has(waMessageId)) {
    console.log(`[webhook] Skipping in-flight duplicate webhook ${waMessageId}`);
    return;
  }

  inFlightMessageIds.add(waMessageId);

  try {
    const existingMessage = await prisma.message.findUnique({
      where: { whatsappMessageId: waMessageId },
      select: { id: true },
    });

    if (existingMessage) {
      console.log(`[webhook] Ignoring duplicate whatsappMessageId ${waMessageId}`);
      return;
    }

    const profileName = contacts
      .find((c) => c.wa_id === phoneNumber)
      ?.profile?.name?.trim();

    let content = '';
    let mediaType: MediaType = MediaType.TEXT;

    if (msg.type === 'text') {
      content = msg.text?.body?.trim() ?? '';
      mediaType = MediaType.TEXT;
    } else if (msg.type === 'audio') {
      const audioId = msg.audio?.id?.trim();
      if (!audioId) {
        console.warn(`[webhook] Audio message missing media id (${waMessageId})`);
        return;
      }
      const { buffer, mimeType } = await downloadWhatsAppMedia(audioId);
      content = await transcribeAudio(buffer, mimeType);
      mediaType = MediaType.AUDIO;
    }

    if (!content) {
      return;
    }

    const existingContact = await prisma.contact.findUnique({
      where: { phoneNumber },
    });

    const contact = existingContact
      ? !existingContact.name && profileName
        ? await prisma.contact.update({
            where: { id: existingContact.id },
            data: { name: profileName },
          })
        : existingContact
      : await prisma.contact.create({
          data: {
            phoneNumber,
            name: profileName || null,
          },
        });

    let userMessage;
    let updatedContact;

    try {
      [userMessage, updatedContact] = await prisma.$transaction([
        prisma.message.create({
          data: {
            contactId: contact.id,
            sender: 'USER',
            content,
            mediaType,
            whatsappMessageId: waMessageId,
          },
        }),
        prisma.contact.update({
          where: { id: contact.id },
          data: { updatedAt: new Date() },
        }),
      ]);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        console.log(`[webhook] Deduplicated concurrent insert for ${waMessageId}`);
        return;
      }
      throw err;
    }

    emitNewMessage({ message: userMessage, contact: updatedContact });

    // Background long-term memory update (runs every 6 user messages)
    void maybeUpdateContactMemory(updatedContact.id).catch((err) => {
      console.error(`[memory] Failed to update memory for ${updatedContact.id}:`, err);
    });

    // Human Takeover active: do not generate or send AI reply
    if (updatedContact.isAiPaused) {
      console.log(
        `[webhook] AI paused for ${updatedContact.phoneNumber} — awaiting human reply`
      );
      return;
    }

    const [config, recentMessagesDesc] = await Promise.all([
      getOrCreateAgentConfig(),
      prisma.message.findMany({
        where: { contactId: updatedContact.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const history = recentMessagesDesc.reverse();
    const replyText = await generateAiReply(updatedContact, history, config);

    // Re-check Human Takeover right before sending in case admin paused mid-generation
    const latestBeforeSend = await prisma.contact.findUnique({
      where: { id: updatedContact.id },
      select: { isAiPaused: true },
    });

    if (latestBeforeSend?.isAiPaused) {
      console.log(
        `[webhook] Admin took over ${updatedContact.phoneNumber} during generation — suppressing AI reply`
      );
      return;
    }

    const sentWaMessageId = await sendWhatsAppText(updatedContact.phoneNumber, replyText);

    const [aiMessage, latestContact] = await prisma.$transaction([
      prisma.message.create({
        data: {
          contactId: updatedContact.id,
          sender: 'AI',
          content: replyText,
          mediaType: MediaType.TEXT,
          whatsappMessageId: sentWaMessageId,
        },
      }),
      prisma.contact.update({
        where: { id: updatedContact.id },
        data: { updatedAt: new Date() },
      }),
    ]);

    emitNewMessage({ message: aiMessage, contact: latestContact });
  } finally {
    inFlightMessageIds.delete(waMessageId);
  }
}

async function processWebhookPayload(payload: WhatsAppWebhookPayload): Promise<void> {
  if (!Array.isArray(payload?.entry)) {
    return;
  }

  for (const entry of payload.entry) {
    if (!Array.isArray(entry.changes)) continue;

    for (const change of entry.changes) {
      const value = change.value;
      if (!value || !Array.isArray(value.messages) || value.messages.length === 0) {
        continue;
      }

      const contacts = Array.isArray(value.contacts) ? value.contacts : [];

      for (const msg of value.messages) {
        try {
          await handleIncomingMessage(msg, contacts);
        } catch (err) {
          console.error('[webhook] Error processing message:', err);
        }
      }
    }
  }
}

export const webhookRouter = Router();

webhookRouter.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (
    mode === 'subscribe' &&
    typeof token === 'string' &&
    env.WHATSAPP_VERIFY_TOKEN &&
    token === env.WHATSAPP_VERIFY_TOKEN
  ) {
    console.log('[webhook] Meta webhook verified successfully.');
    res.status(200).type('text/plain').send(String(challenge ?? ''));
    return;
  }

  res.sendStatus(403);
});

webhookRouter.post('/', (req, res) => {
  // Acknowledge immediately so Meta does not retry while Whisper / LLM run
  res.sendStatus(200);

  const payload = req.body as WhatsAppWebhookPayload;
  void processWebhookPayload(payload).catch((err) => {
    console.error('[webhook] Unhandled webhook processing error:', err);
  });
});
