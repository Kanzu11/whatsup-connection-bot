import { MediaType } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { getOrCreateAgentConfig, prisma } from '../lib/prisma';
import { emitConfigUpdated, emitContactUpdated, emitNewMessage } from '../lib/socket';
import { sendWhatsAppText } from '../services/whatsapp.service';

const toggleAiSchema = z.object({
  isAiPaused: z.boolean().optional(),
});

const memorySchema = z.object({
  profileSummary: z.string(),
});

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message content cannot be empty.'),
});

const updateConfigSchema = z.object({
  systemPrompt: z.string().trim().min(1, 'System prompt cannot be empty.'),
  aiApiUrl: z.string().trim().url('AI API URL must be a valid URL.'),
  aiModel: z.string().trim().min(1, 'AI model name cannot be empty.'),
});

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export const adminRouter = Router();

// GET /api/contacts — ordered by latest message timestamp
adminRouter.get(
  '/contacts',
  asyncHandler(async (_req, res) => {
    const contacts = await prisma.contact.findMany({
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    const formatted = contacts
      .map((contact) => {
        const { messages, _count, ...rest } = contact;
        const lastMessage = messages[0] ?? null;
        return {
          ...rest,
          lastMessage,
          messageCount: _count.messages,
        };
      })
      .sort((a, b) => {
        const aTime = new Date(a.lastMessage?.createdAt ?? a.updatedAt).getTime();
        const bTime = new Date(b.lastMessage?.createdAt ?? b.updatedAt).getTime();
        return bTime - aTime;
      });

    res.json({ contacts: formatted });
  })
);

// GET /api/contacts/:id/messages — full thread + contact memory
adminRouter.get(
  '/contacts/:id/messages',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const contact = await prisma.contact.findUnique({ where: { id } });

    if (!contact) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }

    const messages = await prisma.message.findMany({
      where: { contactId: id },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ contact, messages });
  })
);

// PATCH /api/contacts/:id/toggle-ai — toggle Human Takeover mode
adminRouter.patch(
  '/contacts/:id/toggle-ai',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const parsed = toggleAiSchema.safeParse(req.body ?? {});

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload.' });
      return;
    }

    const existing = await prisma.contact.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }

    const nextPausedState =
      typeof parsed.data.isAiPaused === 'boolean'
        ? parsed.data.isAiPaused
        : !existing.isAiPaused;

    const updated = await prisma.contact.update({
      where: { id },
      data: { isAiPaused: nextPausedState },
    });

    emitContactUpdated(updated);
    res.json({ contact: updated });
  })
);

// PATCH /api/contacts/:id/memory — manually update long-term memory
adminRouter.patch(
  '/contacts/:id/memory',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const parsed = memorySchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload.' });
      return;
    }

    const existing = await prisma.contact.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }

    const updated = await prisma.contact.update({
      where: { id },
      data: { profileSummary: parsed.data.profileSummary },
    });

    emitContactUpdated(updated);
    res.json({ contact: updated });
  })
);

// POST /api/contacts/:id/send — admin sends manual WhatsApp reply during takeover
adminRouter.post(
  '/contacts/:id/send',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const parsed = sendMessageSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload.' });
      return;
    }

    const contact = await prisma.contact.findUnique({ where: { id } });
    if (!contact) {
      res.status(404).json({ error: 'Contact not found.' });
      return;
    }

    const sentWaMessageId = await sendWhatsAppText(
      contact.phoneNumber,
      parsed.data.content
    );

    const [message, updatedContact] = await prisma.$transaction([
      prisma.message.create({
        data: {
          contactId: contact.id,
          sender: 'ADMIN',
          content: parsed.data.content,
          mediaType: MediaType.TEXT,
          whatsappMessageId: sentWaMessageId,
        },
      }),
      prisma.contact.update({
        where: { id: contact.id },
        data: { updatedAt: new Date() },
      }),
    ]);

    emitNewMessage({ message, contact: updatedContact });
    res.status(201).json({ message, contact: updatedContact });
  })
);

// GET /api/config — fetch agent personality & API config
adminRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const config = await getOrCreateAgentConfig();
    res.json({ config });
  })
);

// PUT /api/config — update agent personality & API config
adminRouter.put(
  '/config',
  asyncHandler(async (req, res) => {
    const parsed = updateConfigSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payload.' });
      return;
    }

    const config = await prisma.agentConfig.upsert({
      where: { id: 1 },
      update: {
        systemPrompt: parsed.data.systemPrompt,
        aiApiUrl: parsed.data.aiApiUrl,
        aiModel: parsed.data.aiModel,
      },
      create: {
        id: 1,
        systemPrompt: parsed.data.systemPrompt,
        aiApiUrl: parsed.data.aiApiUrl,
        aiModel: parsed.data.aiModel,
      },
    });

    emitConfigUpdated(config);
    res.json({ config });
  })
);
