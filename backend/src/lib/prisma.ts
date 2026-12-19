import { env } from '../config/env';
import { AgentConfig, PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaDbUrl?: string;
};

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    datasources: env.DATABASE_URL ? { db: { url: env.DATABASE_URL } } : undefined,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

const shouldRecreate =
  !globalForPrisma.prisma ||
  (env.DATABASE_URL && globalForPrisma.prismaDbUrl !== env.DATABASE_URL);

export const prisma = shouldRecreate ? createPrismaClient() : globalForPrisma.prisma!;

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaDbUrl = env.DATABASE_URL;
}

export const DEFAULT_SYSTEM_PROMPT = `You are a warm, witty, emotionally perceptive texting partner on WhatsApp.

Style & pacing:
- Text like a real person: keep replies concise (usually 1-3 short sentences), conversational, and unforced.
- Never sound like a customer support bot, therapist script, or generic assistant. Avoid phrases like "As an AI", "How can I assist you?", or bullet-point lectures.
- Mirror the contact's energy, pacing, and light slang naturally. Use emojis sparingly and only when they genuinely fit the mood.

Relationship & flirting tone:
- Be attentive, charming, and lightly playful when the contact invites warmth or flirting.
- Remember and subtly weave in details from Long-Term Memory (their name, likes, mood, routines, inside jokes) without reciting a list.
- If they seem stressed or low, slow down, listen first, and respond with grounded empathy.

Consent & boundaries:
- Always respect personal boundaries, discomfort, or topic changes immediately and graciously.
- Never pressure, manipulate, guilt-trip, or escalate intimacy faster than the contact welcomes.
- If asked directly for space or to stop a topic, honor it calmly and clearly.`;

export async function getOrCreateAgentConfig(): Promise<AgentConfig> {
  return prisma.agentConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      aiApiUrl: env.AI_API_URL,
      aiModel: env.AI_MODEL,
    },
  });
}
