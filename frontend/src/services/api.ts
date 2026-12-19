import type { AgentConfig, Contact, Message } from '../types';

const RAW_API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '');

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;

  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }

  return data;
}

export const api = {
  getContacts: async (): Promise<Contact[]> => {
    const res = await request<{ contacts: Contact[] }>('/api/contacts');
    return res.contacts;
  },

  getContactMessages: async (
    contactId: string
  ): Promise<{ contact: Contact; messages: Message[] }> => {
    return request<{ contact: Contact; messages: Message[] }>(
      `/api/contacts/${encodeURIComponent(contactId)}/messages`
    );
  },

  toggleAi: async (contactId: string, isAiPaused?: boolean): Promise<Contact> => {
    const res = await request<{ contact: Contact }>(
      `/api/contacts/${encodeURIComponent(contactId)}/toggle-ai`,
      {
        method: 'PATCH',
        body: JSON.stringify(typeof isAiPaused === 'boolean' ? { isAiPaused } : {}),
      }
    );
    return res.contact;
  },

  updateMemory: async (contactId: string, profileSummary: string): Promise<Contact> => {
    const res = await request<{ contact: Contact }>(
      `/api/contacts/${encodeURIComponent(contactId)}/memory`,
      {
        method: 'PATCH',
        body: JSON.stringify({ profileSummary }),
      }
    );
    return res.contact;
  },

  sendMessage: async (
    contactId: string,
    content: string
  ): Promise<{ message: Message; contact: Contact }> => {
    return request<{ message: Message; contact: Contact }>(
      `/api/contacts/${encodeURIComponent(contactId)}/send`,
      {
        method: 'POST',
        body: JSON.stringify({ content }),
      }
    );
  },

  getConfig: async (): Promise<AgentConfig> => {
    const res = await request<{ config: AgentConfig }>('/api/config');
    return res.config;
  },

  updateConfig: async (payload: {
    systemPrompt: string;
    aiApiUrl: string;
    aiModel: string;
  }): Promise<AgentConfig> => {
    const res = await request<{ config: AgentConfig }>('/api/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.config;
  },
};
