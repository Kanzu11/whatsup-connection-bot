export type Sender = 'USER' | 'AI' | 'ADMIN';
export type MediaType = 'TEXT' | 'AUDIO';

export interface Message {
  id: string;
  contactId: string;
  sender: Sender;
  content: string;
  mediaType: MediaType;
  whatsappMessageId: string | null;
  createdAt: string;
}

export interface Contact {
  id: string;
  phoneNumber: string;
  name: string | null;
  profileSummary: string;
  isAiPaused: boolean;
  createdAt: string;
  updatedAt: string;
  lastMessage?: Message | null;
  messageCount?: number;
}

export interface AgentConfig {
  id: number;
  systemPrompt: string;
  aiApiUrl: string;
  aiModel: string;
  updatedAt: string;
}

export interface NewMessageEventPayload {
  message: Message;
  contact: Contact;
}
