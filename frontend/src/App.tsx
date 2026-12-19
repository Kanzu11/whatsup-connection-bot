import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatPanel } from './components/ChatPanel';
import { ContactSidebar } from './components/ContactSidebar';
import { MemorySidebar } from './components/MemorySidebar';
import { PersonalityModal } from './components/PersonalityModal';
import { api } from './services/api';
import { socket } from './services/socket';
import type { AgentConfig, Contact, Message, NewMessageEventPayload } from './types';

function sortContacts(list: Contact[]): Contact[] {
  return [...list].sort((a, b) => {
    const aTime = new Date(a.lastMessage?.createdAt ?? a.updatedAt).getTime();
    const bTime = new Date(b.lastMessage?.createdAt ?? b.updatedAt).getTime();
    return bTime - aTime;
  });
}

export default function App() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [isConnected, setIsConnected] = useState(socket.connected);

  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [togglingAi, setTogglingAi] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const [showMobileChat, setShowMobileChat] = useState(false);
  const [showRightDrawer, setShowRightDrawer] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [config, setConfig] = useState<AgentConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);

  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId]
  );

  // Initial contacts load
  useEffect(() => {
    let active = true;
    const loadContacts = async () => {
      try {
        setLoadingContacts(true);
        const list = await api.getContacts();
        if (!active) return;
        setContacts(sortContacts(list));
        setGlobalError(null);
      } catch (err) {
        if (!active) return;
        setGlobalError(err instanceof Error ? err.message : 'Failed to load contacts.');
      } finally {
        if (active) setLoadingContacts(false);
      }
    };
    void loadContacts();
    return () => {
      active = false;
    };
  }, []);

  // Load selected contact messages
  const handleSelectContact = useCallback(async (contactId: string) => {
    setSelectedId(contactId);
    setShowMobileChat(true);
    setSendError(null);
    setUnreadCounts((prev) => {
      if (!prev[contactId]) return prev;
      const next = { ...prev };
      delete next[contactId];
      return next;
    });

    try {
      setLoadingMessages(true);
      const { contact, messages: thread } = await api.getContactMessages(contactId);
      if (selectedIdRef.current !== contactId) return;

      setMessages(thread);
      setContacts((prev) =>
        sortContacts(
          prev.map((item) =>
            item.id === contact.id
              ? {
                  ...item,
                  ...contact,
                  lastMessage: thread[thread.length - 1] ?? item.lastMessage ?? null,
                  messageCount: thread.length,
                }
              : item
          )
        )
      );
    } catch (err) {
      if (selectedIdRef.current === contactId) {
        setGlobalError(err instanceof Error ? err.message : 'Failed to load messages.');
      }
    } finally {
      if (selectedIdRef.current === contactId) {
        setLoadingMessages(false);
      }
    }
  }, []);

  // Real-time Socket.IO subscriptions
  useEffect(() => {
    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);

    const onNewMessage = ({ message, contact }: NewMessageEventPayload) => {
      setContacts((prev) => {
        const existingIndex = prev.findIndex((c) => c.id === contact.id);
        if (existingIndex === -1) {
          return sortContacts([
            {
              ...contact,
              lastMessage: message,
              messageCount: 1,
            },
            ...prev,
          ]);
        }

        const existing = prev[existingIndex];
        const isSameLast = existing.lastMessage?.id === message.id;
        const updated: Contact = {
          ...existing,
          ...contact,
          lastMessage: message,
          messageCount: isSameLast
            ? (existing.messageCount ?? 1)
            : (existing.messageCount ?? 0) + 1,
        };

        const next = [...prev];
        next[existingIndex] = updated;
        return sortContacts(next);
      });

      if (selectedIdRef.current === message.contactId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) {
            return prev;
          }
          return [...prev, message];
        });
      } else if (message.sender === 'USER') {
        setUnreadCounts((prev) => ({
          ...prev,
          [message.contactId]: (prev[message.contactId] ?? 0) + 1,
        }));
      }
    };

    const onContactUpdated = (updatedContact: Contact) => {
      setContacts((prev) => {
        const exists = prev.some((c) => c.id === updatedContact.id);
        if (!exists) {
          return sortContacts([updatedContact, ...prev]);
        }
        return sortContacts(
          prev.map((item) =>
            item.id === updatedContact.id
              ? {
                  ...item,
                  ...updatedContact,
                  lastMessage: item.lastMessage,
                  messageCount: item.messageCount,
                }
              : item
          )
        );
      });
    };

    const onConfigUpdated = (updatedConfig: AgentConfig) => {
      setConfig(updatedConfig);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('new_message', onNewMessage);
    socket.on('contact_updated', onContactUpdated);
    socket.on('config_updated', onConfigUpdated);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('new_message', onNewMessage);
      socket.off('contact_updated', onContactUpdated);
      socket.off('config_updated', onConfigUpdated);
    };
  }, []);

  const handleToggleAi = async () => {
    if (!selectedContact || togglingAi) return;
    try {
      setTogglingAi(true);
      const updated = await api.toggleAi(selectedContact.id, !selectedContact.isAiPaused);
      setContacts((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c))
      );
      setSendError(null);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to toggle AI state.');
    } finally {
      setTogglingAi(false);
    }
  };

  const handleSendMessage = async (content: string) => {
    if (!selectedContact || sending) return;
    try {
      setSending(true);
      setSendError(null);
      const { message, contact } = await api.sendMessage(selectedContact.id, content);

      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });

      setContacts((prev) =>
        sortContacts(
          prev.map((c) =>
            c.id === contact.id
              ? {
                  ...c,
                  ...contact,
                  lastMessage: message,
                  messageCount:
                    c.lastMessage?.id === message.id
                      ? (c.messageCount ?? 1)
                      : (c.messageCount ?? 0) + 1,
                }
              : c
          )
        )
      );
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send WhatsApp message.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveMemory = async (profileSummary: string) => {
    if (!selectedContact || savingMemory) return;
    try {
      setSavingMemory(true);
      const updated = await api.updateMemory(selectedContact.id, profileSummary);
      setContacts((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c))
      );
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save memory.');
    } finally {
      setSavingMemory(false);
    }
  };

  const handleOpenSettings = async () => {
    setSettingsOpen(true);
    setConfigError(null);
    try {
      setLoadingConfig(true);
      const fetched = await api.getConfig();
      setConfig(fetched);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to load agent config.');
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleSaveConfig = async (payload: {
    systemPrompt: string;
    aiApiUrl: string;
    aiModel: string;
  }) => {
    try {
      setSavingConfig(true);
      setConfigError(null);
      const updated = await api.updateConfig(payload);
      setConfig(updated);
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Failed to save settings.');
      throw err;
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="ios-backdrop relative flex h-screen w-screen flex-col overflow-hidden p-2.5 sm:p-4">
      {globalError && (
        <div className="mb-2.5 flex items-center justify-between rounded-2xl border border-rose-500/20 bg-rose-500/12 px-4 py-2 text-[12.5px] font-medium text-rose-800 backdrop-blur-xl">
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="ml-4 rounded-lg px-2 py-0.5 text-[11.5px] font-semibold hover:bg-rose-500/15"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="relative flex min-h-0 flex-1 gap-3 sm:gap-4">
        {/* Left Sidebar: Contacts */}
        <div
          className={`${
            showMobileChat ? 'hidden md:flex' : 'flex'
          } h-full w-full md:w-auto shrink-0`}
        >
          {loadingContacts ? (
            <div className="glass-panel flex h-full w-full items-center justify-center rounded-[26px] md:w-[320px] lg:w-[336px]">
              <span className="text-[13px] font-medium text-slate-500">
                Loading contacts...
              </span>
            </div>
          ) : (
            <ContactSidebar
              contacts={contacts}
              selectedId={selectedId}
              unreadCounts={unreadCounts}
              isConnected={isConnected}
              onSelect={(id) => void handleSelectContact(id)}
              onOpenSettings={() => void handleOpenSettings()}
            />
          )}
        </div>

        {/* Center Panel: Live Chat */}
        <div
          className={`${
            showMobileChat ? 'flex' : 'hidden md:flex'
          } h-full min-w-0 flex-1`}
        >
          <ChatPanel
            contact={selectedContact}
            messages={messages}
            loadingMessages={loadingMessages}
            togglingAi={togglingAi}
            sending={sending}
            sendError={sendError}
            onToggleAi={() => void handleToggleAi()}
            onSendMessage={handleSendMessage}
            onBackMobile={() => setShowMobileChat(false)}
            onToggleRightDrawer={() => setShowRightDrawer((prev) => !prev)}
          />
        </div>

        {/* Right Sidebar: Long-Term Memory (Desktop) */}
        <div className="hidden h-full xl:flex shrink-0">
          <MemorySidebar
            contact={selectedContact}
            messageCount={selectedContact?.messageCount ?? messages.length}
            saving={savingMemory}
            onSaveMemory={handleSaveMemory}
            onOpenSettings={() => void handleOpenSettings()}
          />
        </div>

        {/* Right Drawer: Long-Term Memory (Mobile / Tablet) */}
        {showRightDrawer && (
          <div
            className="fixed inset-0 z-40 flex justify-end bg-slate-900/20 p-3 backdrop-blur-sm xl:hidden"
            onClick={() => setShowRightDrawer(false)}
          >
            <div
              className="h-full w-full max-w-[340px]"
              onClick={(e) => e.stopPropagation()}
            >
              <MemorySidebar
                contact={selectedContact}
                messageCount={selectedContact?.messageCount ?? messages.length}
                saving={savingMemory}
                onSaveMemory={handleSaveMemory}
                onOpenSettings={() => {
                  setShowRightDrawer(false);
                  void handleOpenSettings();
                }}
                onCloseMobile={() => setShowRightDrawer(false)}
              />
            </div>
          </div>
        )}
      </main>

      {/* Personality Settings Modal */}
      <PersonalityModal
        open={settingsOpen}
        config={config}
        loading={loadingConfig}
        saving={savingConfig}
        error={configError}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />
    </div>
  );
}
