import type { AgentConfig, Contact, Message } from '@prisma/client';
import { env } from '../config/env';
import { getOrCreateAgentConfig, prisma } from '../lib/prisma';
import { emitContactUpdated } from '../lib/socket';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
}

const MEMORY_UPDATE_INTERVAL = 6;

function resolveChatCompletionsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function normalizeTurnsForProvider(messages: ChatMessage[]): ChatMessage[] {
  const systemMessages: ChatMessage[] = [];
  const mergedTurns: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      systemMessages.push(msg);
      continue;
    }

    const last = mergedTurns[mergedTurns.length - 1];
    if (last && last.role === msg.role) {
      last.content = `${last.content}\n${msg.content}`;
    } else {
      mergedTurns.push({ role: msg.role, content: msg.content });
    }
  }

  // Gemini requires the first non-system turn to be from the user
  while (mergedTurns.length > 0 && mergedTurns[0].role === 'assistant') {
    mergedTurns.shift();
  }

  return [...systemMessages, ...mergedTurns];
}

function extractApiErrorMessage(raw: unknown, status: number): string {
  if (Array.isArray(raw) && raw.length > 0) {
    const first = raw[0] as ChatCompletionResponse | undefined;
    if (first?.error?.message) return first.error.message;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as ChatCompletionResponse;
    if (obj.error?.message) return obj.error.message;
  }
  return `HTTP ${status}`;
}

async function callChatCompletion(
  config: Pick<AgentConfig, 'aiApiUrl' | 'aiModel'>,
  messages: ChatMessage[],
  options: { temperature: number; maxTokens: number }
): Promise<string> {
  if (!env.AI_API_KEY) {
    throw new Error('AI_API_KEY (or GEMINI_API_KEY) is not configured.');
  }

  const endpoint = resolveChatCompletionsUrl(config.aiApiUrl);
  const normalizedMessages = normalizeTurnsForProvider(messages);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.AI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.aiModel,
      messages: normalizedMessages,
      temperature: options.temperature,
      max_tokens: options.maxTokens,
    }),
  });

  const rawData = (await response.json().catch(() => ({}))) as unknown;

  if (!response.ok) {
    const details = extractApiErrorMessage(rawData, response.status);
    throw new Error(`AI API request failed: ${details}`);
  }

  const data = rawData as ChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('AI API returned an empty response.');
  }

  return content;
}

export async function generateAiReply(
  contact: Contact,
  history: Message[],
  config: AgentConfig
): Promise<string> {
  const longTermMemory = contact.profileSummary.trim() || 'No long-term notes recorded yet.';
  const contactLabel = contact.name?.trim()
    ? `${contact.name.trim()} (${contact.phoneNumber})`
    : contact.phoneNumber;

  const systemContent = [
    config.systemPrompt.trim(),
    '',
    '---',
    `Current contact: ${contactLabel}`,
    'Long-Term Memory (Profile Summary):',
    longTermMemory,
    '',
    'Note: Messages marked with "[Voice message]:" are transcripts of spoken WhatsApp voice notes sent by the user. Respond naturally as if you listened to them. Reply with only the next WhatsApp message text (no role labels or quotation marks).',
  ].join('\n');

  const messages: ChatMessage[] = [
    { role: 'system', content: systemContent },
    ...history.map<ChatMessage>((msg) => {
      if (msg.sender === 'USER') {
        const text =
          msg.mediaType === 'AUDIO' ? `[Voice message]: ${msg.content}` : msg.content;
        return { role: 'user', content: text };
      }
      return { role: 'assistant', content: msg.content };
    }),
  ];

  return callChatCompletion(config, messages, {
    temperature: 0.75,
    maxTokens: 1024,
  });
}

export async function maybeUpdateContactMemory(contactId: string): Promise<void> {
  const userMessageCount = await prisma.message.count({
    where: {
      contactId,
      sender: 'USER',
    },
  });

  if (userMessageCount === 0 || userMessageCount % MEMORY_UPDATE_INTERVAL !== 0) {
    return;
  }

  const [contact, config, recentMessagesDesc] = await Promise.all([
    prisma.contact.findUnique({ where: { id: contactId } }),
    getOrCreateAgentConfig(),
    prisma.message.findMany({
      where: { contactId },
      orderBy: { createdAt: 'desc' },
      take: 18,
    }),
  ]);

  if (!contact || recentMessagesDesc.length === 0) {
    return;
  }

  const transcript = recentMessagesDesc
    .reverse()
    .map((msg) => {
      const speaker = msg.sender === 'USER' ? 'Contact' : msg.sender === 'ADMIN' ? 'Human Admin' : 'AI';
      const prefix = msg.mediaType === 'AUDIO' ? '[Voice] ' : '';
      return `${speaker}: ${prefix}${msg.content}`;
    })
    .join('\n');

  const memoryPrompt: ChatMessage[] = [
    {
      role: 'system',
      content: `You maintain a concise long-term memory profile for a WhatsApp contact so future conversations stay personal, consistent, and respectful.

Merge the existing profile summary with any newly revealed durable facts from the recent conversation. Capture:
- Preferred name or nickname
- Personality, texting style, humor, slang/emoji preference
- Interests, likes, hobbies, routines, important life details
- Current mood, relationship dynamic, or recurring topics
- Explicit boundaries, sensitivities, or dislikes

Rules:
- Keep existing facts unless contradicted or clearly outdated.
- Only include facts supported by the conversation (no speculation).
- Format as crisp plain-text bullet points, max 250 words.
- Do not add a preamble or sign-off.`,
    },
    {
      role: 'user',
      content: [
        `Existing profile summary:\n${contact.profileSummary.trim() || '(empty)'}`,
        '',
        `Recent conversation:\n${transcript}`,
        '',
        'Return the updated profile summary:',
      ].join('\n'),
    },
  ];

  const updatedSummary = await callChatCompletion(config, memoryPrompt, {
    temperature: 0.25,
    maxTokens: 1024,
  });

  const updatedContact = await prisma.contact.update({
    where: { id: contactId },
    data: { profileSummary: updatedSummary },
  });

  emitContactUpdated(updatedContact);
  console.log(
    `[memory] Updated profileSummary for contact ${contactId} (at ${userMessageCount} user messages)`
  );
}
