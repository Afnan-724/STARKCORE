import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Brain,
  Check,
  ChevronUp,
  Copy,
  History,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { getLocalNowIsoMinute, getUserTimezone } from '../lib/alarmAudio';
import type {
  AiContextStats,
  AiConversationItem,
  AiMemoryItem,
  AiMessageItem,
  AiResponseMode,
  ProposedAiAction,
  UserPreferences,
} from '../types/starkcore';
import { ArcReactor } from '../components/StarkBrand';
import { RichMarkdown } from '../components/RichMarkdown';

interface StarkAiModuleProps {
  isDemo: boolean;
  memories: AiMemoryItem[];
  preferences: UserPreferences;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onRefreshDashboard: () => Promise<void>;
  onAddMemory: (category: string, content: string) => Promise<void>;
  onUpdateMemory: (id: number, category: string, content: string) => Promise<void>;
  onDeleteMemory: (id: number) => Promise<void>;
  onClearMemories: () => Promise<void>;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const MODE_OPTIONS: Array<{
  id: AiResponseMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'quick', label: 'Quick', hint: 'Short, direct answers', icon: Zap },
  { id: 'smart', label: 'Smart', hint: 'Balanced intelligence & speed', icon: Sparkles },
  { id: 'deep', label: 'Deep', hint: 'Step-by-step reasoning & detail', icon: Brain },
];

const INITIAL_WINDOW_SIZE = 40;
const WINDOW_STEP = 30;
const BOTTOM_THRESHOLD_PX = 76;
const LAST_CONVO_STORAGE_KEY = 'starkcore:lastConvoId';

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function makeClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

interface MemoMessageRowProps {
  message: AiMessageItem;
  isCopied: boolean;
  canRegenerate: boolean;
  onCopy: (msg: AiMessageItem) => void;
  onRegenerate: (id: number) => void;
  onConfirmActions: (id: number) => void;
  onCancelActions: (id: number) => void;
}

const MemoMessageRow: React.FC<MemoMessageRowProps> = React.memo(
  ({
    message: m,
    isCopied,
    canRegenerate,
    onCopy,
    onRegenerate,
    onConfirmActions,
    onCancelActions,
  }) => {
    const isUser = m.role === 'user';
    return (
      <div
        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 96px' }}
      >
        <div
          className={`flex items-center gap-2.5 mb-1 px-1 ${
            isUser ? 'text-amber-300' : 'text-cyan-300'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-[0.14em]">
            {isUser ? 'Operator' : 'JARVIS'}
          </span>
          {!isUser && m.id > 0 && (
            <>
              <button
                type="button"
                onClick={() => onCopy(m)}
                title="Copy response"
                className="text-[10px] font-mono text-zinc-400 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              {canRegenerate && (
                <button
                  type="button"
                  onClick={() => onRegenerate(m.id)}
                  title="Regenerate response"
                  className="text-[10px] font-mono text-zinc-400 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Regenerate</span>
                </button>
              )}
            </>
          )}
        </div>
        <div
          className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
            isUser
              ? 'bg-gradient-to-br from-red-700/90 to-red-900/90 border border-amber-400/40 text-amber-50'
              : 'bg-[#070f18]/92 border border-cyan-400/28 text-slate-100'
          }`}
        >
          {m.attachmentName && (
            <div className="mb-1.5 text-[11px] text-amber-200 font-mono">
              Attached: {m.attachmentName}
            </div>
          )}
          {isUser ? (
            <div className="whitespace-pre-wrap break-words">{m.content}</div>
          ) : (
            <RichMarkdown content={m.content} />
          )}
        </div>

        {m.proposedActions && m.proposedActions.length > 0 && (
          <div className="mt-2.5 max-w-[92%] sm:max-w-[85%] w-full rounded-2xl border border-amber-400/40 bg-[#120d0a]/90 p-4">
            <div className="text-xs font-semibold text-amber-300">
              Proposed Actions (
              {m.actionsStatus === 'pending' ? 'Awaiting Confirmation' : m.actionsStatus})
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-100">
              {m.proposedActions.map((act) => (
                <li key={act.id} className="flex items-start gap-2">
                  <span className="text-amber-400">•</span>
                  <span>{act.summary}</span>
                </li>
              ))}
            </ul>

            {m.actionsStatus === 'pending' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onConfirmActions(m.id)}
                  className="stark-btn-gold min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Execute</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelActions(m.id)}
                  className="min-h-[38px] px-3 rounded-lg border border-white/15 text-xs text-slate-300 hover:bg-white/5 flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
);
MemoMessageRow.displayName = 'MemoMessageRow';

export const StarkAiModule: React.FC<StarkAiModuleProps> = ({
  isDemo,
  memories,
  preferences,
  initialPrompt,
  onConsumeInitialPrompt,
  onRefreshDashboard,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearMemories,
}) => {
  const [tab, setTab] = useState<'chat' | 'memory'>('chat');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [responseMode, setResponseMode] = useState<AiResponseMode>('smart');
  const [conversations, setConversations] = useState<AiConversationItem[]>([]);
  const [convoSearch, setConvoSearch] = useState('');
  const [searchingConvos, setSearchingConvos] = useState(false);
  const [editingConvoId, setEditingConvoId] = useState<number | null>(null);
  const [editingConvoTitle, setEditingConvoTitle] = useState('');
  const [confirmDeleteConvoId, setConfirmDeleteConvoId] = useState<number | null>(null);
  const [activeConvoId, setActiveConvoId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [visibleWindowCount, setVisibleWindowCount] = useState(INITIAL_WINDOW_SIZE);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [contextStats, setContextStats] = useState<AiContextStats | null>(null);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string>('JARVIS is thinking...');
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingActions, setStreamingActions] = useState<ProposedAiAction[]>([]);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<AiMessageItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorRetryable, setErrorRetryable] = useState(false);
  const [quotaWarning, setQuotaWarning] = useState<string | null>(null);
  const [lastMetrics, setLastMetrics] = useState<{
    ttftMs: number | null;
    totalMs: number;
    backendPrepMs?: number;
    modelUsed?: string;
    thinkingLevel?: string;
  } | null>(null);
  const [failedPayload, setFailedPayload] = useState<{
    text: string;
    attachment: { name: string; mimeType: string; base64Data: string } | null;
    clientRequestId: string;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingEnabled, setSpeakingEnabled] = useState(preferences.voiceEnabled);
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);

  const [memCategory, setMemCategory] = useState('preference');
  const [memContent, setMemContent] = useState('');
  const [memSearch, setMemSearch] = useState('');
  const [editingMemId, setEditingMemId] = useState<number | null>(null);
  const [confirmClearMemories, setConfirmClearMemories] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const activeConvoIdRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const stickToBottomRef = useRef(true);
  const scrollRafRef = useRef<number | null>(null);
  const streamFlushRafRef = useRef<number | null>(null);
  const latestStreamTextRef = useRef('');
  const pendingPrependScrollRef = useRef<{ prevHeight: number; prevTop: number } | null>(null);
  const lastTouchYRef = useRef<number | null>(null);
  const allConvosCacheRef = useRef<AiConversationItem[]>([]);

  useEffect(() => {
    activeConvoIdRef.current = activeConvoId;
    if (activeConvoId && !isDemo) {
      try {
        window.localStorage.setItem(LAST_CONVO_STORAGE_KEY, String(activeConvoId));
      } catch {
        // Ignore storage errors
      }
    }
  }, [activeConvoId, isDemo]);

  const parseJsonSafe = async <T,>(res: Response): Promise<T | null> => {
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  // Scroll strictly inside messagesContainerRef — NEVER calls scrollIntoView (which scrolls window & background video)
  const scrollContainerToBottom = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = messagesContainerRef.current;
      if (!el || !stickToBottomRef.current) return;
      el.scrollTop = el.scrollHeight;
    });
  }, []);

  const jumpToLatest = useCallback(() => {
    const el = messagesContainerRef.current;
    stickToBottomRef.current = true;
    setShowScrollBottom(false);
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, []);

  // Preserve exact reading position when older messages are prepended
  useEffect(() => {
    const pending = pendingPrependScrollRef.current;
    const el = messagesContainerRef.current;
    if (pending && el) {
      const heightDelta = el.scrollHeight - pending.prevHeight;
      el.scrollTop = pending.prevTop + heightDelta;
      pendingPrependScrollRef.current = null;
    }
  }, [visibleWindowCount]);

  const loadMoreOlderMessages = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    pendingPrependScrollRef.current = {
      prevHeight: el.scrollHeight,
      prevTop: el.scrollTop,
    };
    setVisibleWindowCount((prev) => prev + WINDOW_STEP);
  }, []);

  const handleLoadAllMessages = useCallback(() => {
    const el = messagesContainerRef.current;
    if (el) {
      pendingPrependScrollRef.current = {
        prevHeight: el.scrollHeight,
        prevTop: el.scrollTop,
      };
    }
    setVisibleWindowCount(messages.length + 10);
  }, [messages.length]);

  const handleChatScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= BOTTOM_THRESHOLD_PX;
    stickToBottomRef.current = atBottom;
    setShowScrollBottom((prev) => (prev === !atBottom ? prev : !atBottom));

    // Seamlessly load older batch when scrolling close to top
    if (el.scrollTop < 140 && visibleWindowCount < messages.length && !pendingPrependScrollRef.current) {
      loadMoreOlderMessages();
    }
  }, [loadMoreOlderMessages, messages.length, visibleWindowCount]);

  // Immediately unlock auto-scroll on explicit upward wheel or touch gesture while streaming
  const handleWheelIntent = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY < 0) {
      stickToBottomRef.current = false;
      setShowScrollBottom(true);
    }
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchYRef.current = e.touches[0]?.clientY ?? null;
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const prev = lastTouchYRef.current;
    const curr = e.touches[0]?.clientY ?? null;
    if (prev !== null && curr !== null && curr - prev > 6) {
      stickToBottomRef.current = false;
      setShowScrollBottom(true);
    }
    lastTouchYRef.current = curr;
  }, []);

  // Only scroll container directly when user is pinned at bottom (no per-token smooth animations!)
  useEffect(() => {
    if (stickToBottomRef.current && !pendingPrependScrollRef.current) {
      scrollContainerToBottom();
    }
  }, [messages.length, streamingContent, optimisticUserMsg, scrollContainerToBottom]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setTab('chat');
      setInput(initialPrompt.trim());
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
      if (streamFlushRafRef.current !== null) window.cancelAnimationFrame(streamFlushRafRef.current);
    };
  }, []);

  // Initial conversation load & restore last active conversation from localStorage
  useEffect(() => {
    if (isDemo) {
      const demoConvo: AiConversationItem = {
        id: 1,
        title: 'Stark Command Briefing',
        updatedAt: new Date().toISOString(),
        messageCount: 1,
      };
      allConvosCacheRef.current = [demoConvo];
      setConversations([demoConvo]);
      setActiveConvoId(1);
      setMessages([
        {
          id: 1,
          conversationId: 1,
          role: 'assistant',
          content:
            'JARVIS online. Sign in with Google to activate real-time streaming Gemini intelligence, persistent multi-session history, long-term memory, voice briefings, and PostgreSQL action execution.',
          proposedActions: [],
          actionsStatus: 'none',
          attachmentName: null,
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    const loadConvos = async () => {
      try {
        const res = await authFetch('/api/ai/conversations');
        const data = await parseJsonSafe<{ conversations?: AiConversationItem[]; error?: string }>(res);
        if (!res.ok || !data?.conversations) {
          throw new Error(data?.error || `Failed to load conversations (HTTP ${res.status})`);
        }
        allConvosCacheRef.current = data.conversations;
        setConversations(data.conversations);
        if (data.conversations.length > 0) {
          let savedId: number | null = null;
          try {
            const raw = window.localStorage.getItem(LAST_CONVO_STORAGE_KEY);
            savedId = raw ? Number(raw) : null;
          } catch {
            savedId = null;
          }
          const matched = savedId ? data.conversations.find((c) => c.id === savedId) : null;
          setActiveConvoId(matched ? matched.id : data.conversations[0].id);
        } else {
          const createRes = await authFetch('/api/ai/conversations', {
            method: 'POST',
            body: JSON.stringify({ title: 'New JARVIS Session' }),
          });
          const created = await parseJsonSafe<AiConversationItem & { error?: string }>(createRes);
          if (!createRes.ok || !created?.id) {
            throw new Error(created?.error || 'Failed to create initial JARVIS session.');
          }
          allConvosCacheRef.current = [created];
          setConversations([created]);
          setActiveConvoId(created.id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load JARVIS history.');
      }
    };
    void loadConvos();
  }, [isDemo]);

  // Debounced server-side search across conversation titles AND message contents
  useEffect(() => {
    const trimmed = convoSearch.trim();
    if (isDemo) {
      if (!trimmed) {
        setConversations(allConvosCacheRef.current);
      } else {
        const lower = trimmed.toLowerCase();
        setConversations(
          allConvosCacheRef.current.filter((c) => c.title.toLowerCase().includes(lower)),
        );
      }
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearchingConvos(true);
      try {
        const url = trimmed
          ? `/api/ai/conversations?q=${encodeURIComponent(trimmed)}`
          : '/api/ai/conversations';
        const res = await authFetch(url);
        const data = await parseJsonSafe<{ conversations?: AiConversationItem[] }>(res);
        if (res.ok && data?.conversations) {
          if (!trimmed) {
            allConvosCacheRef.current = data.conversations;
          }
          setConversations(data.conversations);
        }
      } finally {
        setSearchingConvos(false);
      }
    }, 240);

    return () => window.clearTimeout(timer);
  }, [convoSearch, isDemo]);

  // Load full persistent message history when switching conversations
  useEffect(() => {
    if (isDemo || !activeConvoId) return;
    const requestedId = activeConvoId;
    setLoadingMessages(true);
    setVisibleWindowCount(INITIAL_WINDOW_SIZE);
    setShowScrollBottom(false);
    stickToBottomRef.current = true;
    const loadMessages = async () => {
      try {
        const res = await authFetch(`/api/ai/conversations/${requestedId}/messages`);
        const data = await parseJsonSafe<{ messages?: AiMessageItem[]; error?: string }>(res);
        if (!res.ok || !data?.messages) {
          throw new Error(data?.error || `Failed to load messages (HTTP ${res.status})`);
        }
        if (activeConvoIdRef.current === requestedId) {
          setMessages(data.messages);
          stickToBottomRef.current = true;
          window.requestAnimationFrame(() => {
            const el = messagesContainerRef.current;
            if (el) el.scrollTop = el.scrollHeight;
          });
        }
      } catch (err) {
        if (activeConvoIdRef.current === requestedId) {
          setError(err instanceof Error ? err.message : 'Unable to fetch messages.');
        }
      } finally {
        if (activeConvoIdRef.current === requestedId) {
          setLoadingMessages(false);
        }
      }
    };
    void loadMessages();
  }, [activeConvoId, isDemo]);

  const speakText = (text: string) => {
    if (!speakingEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/```[\s\S]*?```/g, ' Code block omitted. ').replace(/[*#`_]/g, '');
    if (!cleaned.trim()) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = preferences.voiceRate || 1;
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setError('Speech recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    const recognition = new Rec();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognition.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Attachment must be under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64Data = result.includes(',') ? result.split(',')[1] : result;
      setAttachment({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
      });
    };
    reader.readAsDataURL(file);
  };

  const resetErrorState = () => {
    setError(null);
    setErrorCode(null);
    setErrorRetryable(false);
    setFailedPayload(null);
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const handleNewChat = async () => {
    if (isDemo) return;
    handleStopGeneration();
    resetErrorState();
    setQuotaWarning(null);
    setMobileHistoryOpen(false);
    try {
      const res = await authFetch('/api/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({ title: 'New JARVIS Session' }),
      });
      const created = await parseJsonSafe<AiConversationItem & { error?: string }>(res);
      if (!res.ok || !created?.id) {
        throw new Error(created?.error || `Could not start new session (HTTP ${res.status}).`);
      }
      allConvosCacheRef.current = [created, ...allConvosCacheRef.current];
      setConversations((prev) => [created, ...prev]);
      setActiveConvoId(created.id);
      setMessages([]);
      setStreamingContent('');
      setStreamingActions([]);
      setOptimisticUserMsg(null);
      setConvoSearch('');
      setContextStats(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create new session.');
    }
  };

  const handleRenameChat = async (id: number) => {
    const trimmed = editingConvoTitle.trim();
    setEditingConvoId(null);
    if (!trimmed || isDemo) return;
    try {
      const res = await authFetch(`/api/ai/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: trimmed }),
      });
      if (!res.ok) {
        throw new Error(`Failed to rename conversation (HTTP ${res.status}).`);
      }
      const updateList = (list: AiConversationItem[]) =>
        list.map((c) => (c.id === id ? { ...c, title: trimmed, updatedAt: new Date().toISOString() } : c));
      allConvosCacheRef.current = updateList(allConvosCacheRef.current);
      setConversations((prev) => updateList(prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  };

  const handleDeleteChat = async (id: number) => {
    if (isDemo) return;
    setConfirmDeleteConvoId(null);
    handleStopGeneration();
    resetErrorState();
    try {
      const res = await authFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        throw new Error(`Failed to delete session (HTTP ${res.status}).`);
      }
      const remaining = conversations.filter((c) => c.id !== id);
      allConvosCacheRef.current = allConvosCacheRef.current.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeConvoId === id) {
        if (remaining.length > 0) {
          setActiveConvoId(remaining[0].id);
        } else {
          await handleNewChat();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session.');
    }
  };

  const streamRequest = async (params: {
    text: string;
    attachment: { name: string; mimeType: string; base64Data: string } | null;
    regenerateFromMessageId?: number | null;
    clientRequestId?: string;
  }) => {
    const trimmed = params.text.trim();
    if (!trimmed || sendingRef.current) return;

    const reqId = params.clientRequestId || makeClientRequestId();
    resetErrorState();
    setQuotaWarning(null);

    if (isDemo) {
      const userMsg: AiMessageItem = {
        id: Date.now(),
        conversationId: 1,
        role: 'user',
        content: trimmed,
        proposedActions: [],
        actionsStatus: 'none',
        attachmentName: params.attachment?.name ?? null,
        createdAt: new Date().toISOString(),
      };
      const aiMsg: AiMessageItem = {
        id: Date.now() + 1,
        conversationId: 1,
        role: 'assistant',
        content:
          'Demo Mode cannot reach the authenticated Gemini streaming route. Sign in with Google to run live JARVIS conversations, coding help, reminders, alarms, and PostgreSQL actions.',
        proposedActions: [],
        actionsStatus: 'none',
        attachmentName: null,
        createdAt: new Date().toISOString(),
      };
      stickToBottomRef.current = true;
      setMessages((prev) => [...prev, userMsg, aiMsg]);
      setInput('');
      setAttachment(null);
      return;
    }

    const targetConvoId = activeConvoIdRef.current;
    if (!targetConvoId) return;

    sendingRef.current = true;
    setSending(true);
    setStreamStatus(
      responseMode === 'deep' ? 'Initializing deep reasoning...' : 'JARVIS is thinking...',
    );
    latestStreamTextRef.current = '';
    setStreamingContent('');
    setStreamingActions([]);
    stickToBottomRef.current = true;
    setShowScrollBottom(false);

    const isRegen = typeof params.regenerateFromMessageId === 'number';
    let localOptimisticUserMsg: AiMessageItem | null = null;
    if (!isRegen) {
      setInput('');
      setAttachment(null);
      localOptimisticUserMsg = {
        id: -Date.now(),
        conversationId: targetConvoId,
        role: 'user',
        content: trimmed,
        proposedActions: [],
        actionsStatus: 'none',
        attachmentName: params.attachment?.name ?? null,
        createdAt: new Date().toISOString(),
      };
      setOptimisticUserMsg(localOptimisticUserMsg);
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== params.regenerateFromMessageId));
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let receivedServerError = false;
    let streamCompleted = false;
    let accumulated = '';
    let localActions: ProposedAiAction[] = [];

    const flushStreamingText = () => {
      if (streamFlushRafRef.current !== null) return;
      streamFlushRafRef.current = window.requestAnimationFrame(() => {
        streamFlushRafRef.current = null;
        if (activeConvoIdRef.current === targetConvoId) {
          setStreamingContent(latestStreamTextRef.current);
        }
      });
    };

    try {
      const res = await authFetch(`/api/ai/conversations/${targetConvoId}/stream`, {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          message: trimmed,
          mode: responseMode,
          attachment: params.attachment,
          timezone: getUserTimezone(),
          localNowIso: getLocalNowIsoMinute(),
          regenerateFromMessageId: params.regenerateFromMessageId ?? undefined,
          clientRequestId: reqId,
        }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const errJson = await parseJsonSafe<{ error?: string; code?: string; retryable?: boolean }>(res);
        receivedServerError = true;
        setErrorCode(errJson?.code ?? null);
        setErrorRetryable(errJson?.retryable !== false);
        setFailedPayload({ text: trimmed, attachment: params.attachment, clientRequestId: reqId });
        throw new Error(errJson?.error || `JARVIS failed to connect (HTTP ${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const processEventBlock = (block: string) => {
        if (!block.trim()) return;
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) return;

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === 'status') {
          if (typeof payload['label'] === 'string') {
            setStreamStatus(payload['label']);
          }
        } else if (eventName === 'delta') {
          const chunk = typeof payload['text'] === 'string' ? payload['text'] : '';
          if (chunk) {
            accumulated += chunk;
            latestStreamTextRef.current = accumulated;
            flushStreamingText();
          }
        } else if (eventName === 'actions') {
          const acts = Array.isArray(payload['proposedActions'])
            ? (payload['proposedActions'] as ProposedAiAction[])
            : [];
          localActions = acts;
          if (activeConvoIdRef.current === targetConvoId) {
            setStreamingActions(acts);
          }
        } else if (eventName === 'done') {
          streamCompleted = true;
          if (streamFlushRafRef.current !== null) {
            window.cancelAnimationFrame(streamFlushRafRef.current);
            streamFlushRafRef.current = null;
          }
          const userMessage = payload['userMessage'] as AiMessageItem | undefined;
          const assistantMessage = payload['assistantMessage'] as AiMessageItem | undefined;
          const fallbackUsed = Boolean(payload['fallbackUsed']);
          const nextTitle =
            typeof payload['conversationTitle'] === 'string' ? payload['conversationTitle'] : null;
          const stats = payload['contextStats'] as AiContextStats | undefined;
          if (stats) {
            setContextStats(stats);
          }

          const rawMetrics = payload['metrics'] as
            | {
                ttftMs?: number | null;
                totalMs?: number;
                backendPrepMs?: number;
                thinkingLevel?: string;
              }
            | undefined;
          if (rawMetrics && typeof rawMetrics.totalMs === 'number') {
            setLastMetrics({
              ttftMs: typeof rawMetrics.ttftMs === 'number' ? rawMetrics.ttftMs : null,
              totalMs: rawMetrics.totalMs,
              backendPrepMs: rawMetrics.backendPrepMs,
              modelUsed: typeof payload['modelUsed'] === 'string' ? payload['modelUsed'] : undefined,
              thinkingLevel: rawMetrics.thinkingLevel,
            });
          }

          if (fallbackUsed) {
            setQuotaWarning(
              'Primary Gemini Flash-Lite model hit a temporary limit, so JARVIS responded via the backup Gemini model.',
            );
          }

          if (activeConvoIdRef.current === targetConvoId && assistantMessage) {
            setOptimisticUserMsg(null);
            latestStreamTextRef.current = '';
            setStreamingContent('');
            setStreamingActions([]);
            setMessages((prev) => {
              const next = [...prev];
              if (!isRegen && userMessage && !next.some((m) => m.id === userMessage.id)) {
                next.push(userMessage);
              }
              if (!next.some((m) => m.id === assistantMessage.id)) {
                next.push(assistantMessage);
              }
              return next;
            });
          }

          const bump = (prev: AiConversationItem[]) => {
            const updated = prev.map((c) =>
              c.id === targetConvoId
                ? {
                    ...c,
                    title: nextTitle || c.title,
                    updatedAt: new Date().toISOString(),
                    messageCount: stats?.totalMessages ?? (c.messageCount ?? 0) + (isRegen ? 0 : 2),
                    hasSummary: stats ? stats.summarizedMessages > 0 : c.hasSummary,
                  }
                : c,
            );
            const activeItem = updated.find((c) => c.id === targetConvoId);
            if (!activeItem) return updated;
            return [activeItem, ...updated.filter((c) => c.id !== targetConvoId)];
          };
          allConvosCacheRef.current = bump(allConvosCacheRef.current);
          setConversations((prev) => bump(prev));

          if (assistantMessage && !payload['aborted']) {
            speakText(assistantMessage.content);
          }
        } else if (eventName === 'aborted') {
          streamCompleted = true;
          latestStreamTextRef.current = '';
          setOptimisticUserMsg(null);
          setStreamingContent('');
          setStreamingActions([]);
        } else if (eventName === 'error') {
          receivedServerError = true;
          const msg = typeof payload['error'] === 'string' ? payload['error'] : 'JARVIS encountered an error.';
          const code = typeof payload['code'] === 'string' ? payload['code'] : null;
          const retryable = payload['retryable'] !== false;
          setErrorCode(code);
          setErrorRetryable(retryable);
          setFailedPayload({ text: trimmed, attachment: params.attachment, clientRequestId: reqId });
          throw new Error(msg);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';
        for (const block of parts) {
          processEventBlock(block);
        }
      }
      if (buffer.trim()) {
        processEventBlock(buffer);
      }

      if (!streamCompleted && accumulated.trim() && activeConvoIdRef.current === targetConvoId) {
        const resMsgs = await authFetch(`/api/ai/conversations/${targetConvoId}/messages`);
        const jsonMsgs = await parseJsonSafe<{ messages?: AiMessageItem[] }>(resMsgs);
        if (jsonMsgs?.messages) {
          setMessages(jsonMsgs.messages);
        }
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        if (accumulated.trim() && activeConvoIdRef.current === targetConvoId) {
          const tempMsg: AiMessageItem = {
            id: -Date.now() - 1,
            conversationId: targetConvoId,
            role: 'assistant',
            content: accumulated.trim(),
            proposedActions: localActions,
            actionsStatus: localActions.length > 0 ? 'pending' : 'none',
            attachmentName: null,
            createdAt: new Date().toISOString(),
          };
          setMessages((prev) => [
            ...prev,
            ...(localOptimisticUserMsg && !isRegen ? [localOptimisticUserMsg] : []),
            tempMsg,
          ]);
        }
        window.setTimeout(async () => {
          if (activeConvoIdRef.current !== targetConvoId) return;
          const resMsgs = await authFetch(`/api/ai/conversations/${targetConvoId}/messages`).catch(() => null);
          if (!resMsgs?.ok) return;
          const jsonMsgs = await parseJsonSafe<{ messages?: AiMessageItem[] }>(resMsgs);
          if (jsonMsgs?.messages && activeConvoIdRef.current === targetConvoId) {
            setMessages(jsonMsgs.messages);
          }
        }, 450);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to reach JARVIS.');
        if (!receivedServerError) {
          setFailedPayload({ text: trimmed, attachment: params.attachment, clientRequestId: reqId });
          setErrorRetryable(true);
        }
      }
    } finally {
      if (streamFlushRafRef.current !== null) {
        window.cancelAnimationFrame(streamFlushRafRef.current);
        streamFlushRafRef.current = null;
      }
      latestStreamTextRef.current = '';
      setOptimisticUserMsg(null);
      setStreamingContent('');
      setStreamingActions([]);
      setSending(false);
      sendingRef.current = false;
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await streamRequest({ text: input, attachment });
  };

  const handleRetry = async () => {
    if (!failedPayload) return;
    await streamRequest({
      text: failedPayload.text,
      attachment: failedPayload.attachment,
      clientRequestId: failedPayload.clientRequestId,
    });
  };

  const handleRegenerate = useCallback(
    async (assistantMsgId: number) => {
      if (sendingRef.current || isDemo) return;
      const idx = messages.findIndex((m) => m.id === assistantMsgId);
      if (idx === -1) return;
      const precedingUser = idx > 0 && messages[idx - 1]?.role === 'user' ? messages[idx - 1] : null;
      if (!precedingUser) return;
      await streamRequest({
        text: precedingUser.content,
        attachment: null,
        regenerateFromMessageId: assistantMsgId,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDemo, messages],
  );

  const handleCopyMessage = useCallback(async (msg: AiMessageItem) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  }, []);

  const handleConfirmActions = useCallback(
    async (msgId: number) => {
      resetErrorState();
      const res = await authFetch(`/api/ai/messages/${msgId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ timezone: getUserTimezone() }),
      });
      const data = await parseJsonSafe<{ message?: AiMessageItem; error?: string }>(res);
      if (!res.ok || !data?.message) {
        setError(data?.error || 'Failed to execute proposed actions.');
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === msgId ? data.message! : m)));
      await onRefreshDashboard();
    },
    [onRefreshDashboard],
  );

  const handleCancelActions = useCallback(async (msgId: number) => {
    const res = await authFetch(`/api/ai/messages/${msgId}/cancel`, { method: 'POST' });
    const data = await parseJsonSafe<{ message?: AiMessageItem }>(res);
    if (res.ok && data?.message) {
      setMessages((prev) => prev.map((m) => (m.id === msgId ? data.message! : m)));
    }
  }, []);

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim()) return;
    if (editingMemId !== null) {
      await onUpdateMemory(editingMemId, memCategory, memContent.trim());
      setEditingMemId(null);
    } else {
      await onAddMemory(memCategory, memContent.trim());
    }
    setMemContent('');
  };

  const reactorState: 'idle' | 'listening' | 'thinking' = sending
    ? 'thinking'
    : listening
    ? 'listening'
    : 'idle';

  const reactorCaption = sending
    ? streamingContent
      ? 'Streaming response...'
      : streamStatus
    : listening
    ? 'Listening to voice input...'
    : `${MODE_OPTIONS.find((m) => m.id === responseMode)?.label ?? 'Smart'} mode ready`;

  const lastAssistantMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  const allVisibleMessages = useMemo(
    () => (optimisticUserMsg ? [...messages, optimisticUserMsg] : messages),
    [messages, optimisticUserMsg],
  );

  const hiddenOlderCount = Math.max(0, allVisibleMessages.length - visibleWindowCount);
  const renderedMessages = useMemo(
    () => (hiddenOlderCount > 0 ? allVisibleMessages.slice(hiddenOlderCount) : allVisibleMessages),
    [allVisibleMessages, hiddenOlderCount],
  );

  const filteredMemories = useMemo(() => {
    const q = memSearch.trim().toLowerCase();
    if (!q) return memories;
    return memories.filter(
      (m) => m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q),
    );
  }, [memories, memSearch]);

  const activeConvo = useMemo(
    () => conversations.find((c) => c.id === activeConvoId) ?? null,
    [conversations, activeConvoId],
  );

  const isQuotaError = errorCode === 'QUOTA_EXHAUSTED' || errorCode === 'RATE_LIMITED';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full min-h-0">
      <button
        type="button"
        onClick={() => void handleNewChat()}
        className="stark-btn-gold w-full min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
      >
        <Plus className="w-4 h-4" />
        <span>New Session</span>
      </button>

      {/* Search conversations by title or message text */}
      <div className="relative mt-3 shrink-0">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={convoSearch}
          onChange={(e) => setConvoSearch(e.target.value)}
          placeholder="Search chats..."
          className="stark-input w-full min-h-[36px] rounded-lg pl-8 pr-7 text-xs placeholder:text-slate-500"
        />
        {convoSearch && (
          <button
            type="button"
            onClick={() => setConvoSearch('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
        {searchingConvos ? (
          <div className="py-6 text-center text-[11px] text-slate-400">Searching history...</div>
        ) : conversations.length === 0 ? (
          <div className="py-6 text-center text-[11px] text-slate-400">
            {convoSearch ? 'No matching conversations.' : 'No saved sessions yet.'}
          </div>
        ) : (
          conversations.map((c) => {
            const isActive = c.id === activeConvoId;
            const isEditing = editingConvoId === c.id;
            const isConfirmingDelete = confirmDeleteConvoId === c.id;

            return (
              <div
                key={c.id}
                onClick={() => {
                  if (isEditing || isConfirmingDelete) return;
                  if (c.id === activeConvoId) {
                    setMobileHistoryOpen(false);
                    return;
                  }
                  handleStopGeneration();
                  resetErrorState();
                  setQuotaWarning(null);
                  setActiveConvoId(c.id);
                  setMobileHistoryOpen(false);
                }}
                className={`group rounded-xl px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-red-900/50 to-amber-500/15 text-white border border-amber-400/35'
                    : 'text-slate-300 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleRenameChat(c.id);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      autoFocus
                      type="text"
                      value={editingConvoTitle}
                      onChange={(e) => setEditingConvoTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingConvoId(null);
                      }}
                      className="stark-input flex-1 min-w-0 rounded-md px-2 py-1 text-xs"
                    />
                    <button
                      type="submit"
                      aria-label="Save title"
                      className="p-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingConvoId(null)}
                      aria-label="Cancel rename"
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : isConfirmingDelete ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-[11px] text-red-200">Delete chat?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteChat(c.id)}
                        className="px-2 py-0.5 rounded bg-red-600/80 hover:bg-red-500 text-[10px] font-semibold text-white cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteConvoId(null)}
                        className="px-2 py-0.5 rounded border border-white/15 text-[10px] text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{c.title}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                        <span>{formatRelativeTime(c.updatedAt)}</span>
                        {typeof c.messageCount === 'number' && c.messageCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MessageSquare className="w-2.5 h-2.5" />
                              {c.messageCount}
                            </span>
                          </>
                        )}
                        {c.hasSummary && (
                          <span title="Long-term summary active" className="text-cyan-300">
                            · mem
                          </span>
                        )}
                      </div>
                    </div>
                    {!isDemo && (
                      <div className="flex items-center gap-0.5 opacity-80 lg:opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingConvoId(c.id);
                            setEditingConvoTitle(c.title);
                            setConfirmDeleteConvoId(null);
                          }}
                          aria-label="Rename conversation"
                          className="text-slate-400 hover:text-amber-300 p-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteConvoId(c.id);
                            setEditingConvoId(null);
                          }}
                          aria-label="Delete conversation"
                          className="text-slate-400 hover:text-red-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#04060c]/98 backdrop-blur-xl p-3 sm:p-5 flex flex-col gap-3 overflow-hidden'
          : 'space-y-5'
      }
    >
      {/* JARVIS Header */}
      <div className="stark-panel-cyan rounded-2xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4">
          <ArcReactor size="md" state={reactorState} label="JARVIS Core" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              J.A.R.V.I.S.
            </h1>
            <p className="text-xs text-cyan-200/85 mt-0.5">{reactorCaption}</p>
            <p className="text-[11px] text-slate-300/75 mt-1">
              Persona: <span className="uppercase text-amber-300">{preferences.aiPersona}</span> ·{' '}
              {memories.length} memories ·{' '}
              {messages.length} msgs in thread
              {contextStats?.summarizedMessages
                ? ` · ${contextStats.summarizedMessages} compacted`
                : activeConvo?.hasSummary
                ? ' · summary active'
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab === 'chat' && (
            <button
              type="button"
              onClick={() => setMobileHistoryOpen((v) => !v)}
              className="lg:hidden min-h-[40px] px-3 rounded-xl border border-amber-400/35 bg-black/40 text-xs font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>History</span>
            </button>
          )}

          {/* Smart Response Mode Selector */}
          {tab === 'chat' && (
            <div
              className="flex items-center p-1 rounded-xl bg-black/45 border border-cyan-400/25"
              role="group"
              aria-label="JARVIS response mode"
            >
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = responseMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setResponseMode(opt.id)}
                    title={opt.hint}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? opt.id === 'deep'
                          ? 'bg-gradient-to-r from-cyan-600 to-amber-500 text-white'
                          : opt.id === 'quick'
                          ? 'bg-amber-500/85 text-black'
                          : 'bg-cyan-500/30 border border-cyan-300/40 text-cyan-50'
                        : 'text-slate-300 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/10">
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'chat'
                  ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Interface
            </button>
            <button
              type="button"
              onClick={() => setTab('memory')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'memory'
                  ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Memory ({memories.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSpeakingEnabled((v) => !v)}
            title={speakingEnabled ? 'Mute JARVIS Voice' : 'Enable JARVIS Voice'}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-cyan-400/30 bg-black/40 text-cyan-300 hover:bg-cyan-500/15 cursor-pointer"
          >
            {speakingEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Exit full-screen chat' : 'Open full-screen chat'}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-amber-400/30 bg-black/40 text-amber-300 hover:bg-amber-500/15 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {quotaWarning && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-950/45 px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{quotaWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setQuotaWarning(null)}
            className="text-amber-300/80 hover:text-white cursor-pointer"
            aria-label="Dismiss warning"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          className={`rounded-xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 border ${
            isQuotaError
              ? 'border-amber-500/50 bg-amber-950/60 text-amber-100'
              : 'border-red-500/40 bg-red-950/60 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {isQuotaError && <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />}
            <span>{error}</span>
          </div>
          {errorRetryable && failedPayload && (
            <button
              type="button"
              onClick={handleRetry}
              disabled={sending}
              className={`self-start sm:self-center min-h-[34px] px-3 rounded-lg border text-white font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isQuotaError
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40'
                  : 'bg-red-500/20 hover:bg-red-500/30 border-red-400/40'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          )}
        </div>
      )}

      {tab === 'chat' ? (
        <div
          className={`grid grid-cols-1 lg:grid-cols-4 gap-5 ${
            isFullscreen ? 'flex-1 min-h-0' : ''
          }`}
        >
          {/* Desktop Conversation History Sidebar */}
          <div
            className={`hidden lg:flex stark-panel rounded-2xl p-4 flex-col min-h-0 ${
              isFullscreen ? 'h-full' : 'h-[620px] xl:h-[680px]'
            }`}
          >
            {renderSidebarContent()}
          </div>

          {/* Mobile History Drawer */}
          {mobileHistoryOpen && (
            <div
              className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex"
              onClick={() => setMobileHistoryOpen(false)}
            >
              <div
                className="w-[84%] max-w-xs h-full bg-[#070a10]/96 border-r border-amber-500/25 p-4 flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-white/10">
                  <span className="font-display text-lg font-bold text-white">Chat History</span>
                  <button
                    type="button"
                    onClick={() => setMobileHistoryOpen(false)}
                    aria-label="Close history"
                    className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 min-h-0">{renderSidebarContent()}</div>
              </div>
            </div>
          )}

          {/* Chat Workspace — Single Independent Scroll Container */}
          <div
            className={`relative lg:col-span-3 stark-panel rounded-2xl flex flex-col overflow-hidden ${
              isFullscreen ? 'h-full min-h-0' : 'h-[68dvh] min-h-[520px] max-h-[680px] sm:h-[620px] xl:h-[680px]'
            }`}
          >
            {/* Scrollable Messages Viewport (independent from window scroll & background video) */}
            <div
              ref={messagesContainerRef}
              onScroll={handleChatScroll}
              onWheel={handleWheelIntent}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4"
              style={{ overflowAnchor: 'auto', WebkitOverflowScrolling: 'touch' }}
            >
              {loadingMessages && messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-cyan-200/80 gap-2.5">
                  <ArcReactor size="sm" state="thinking" />
                  <span>Loading conversation history...</span>
                </div>
              ) : allVisibleMessages.length === 0 && !sending ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto">
                  <ArcReactor size="lg" state={reactorState} />
                  <h3 className="mt-5 font-display text-xl font-bold text-white">
                    At your service.
                  </h3>
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    Ask anything — coding, math, exam prep, debugging, brainstorming, daily planning,
                    or issue commands to create tasks, alarms, and reminders with confirmation.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {[
                      'Explain recursion in Java with a simple example',
                      'What are my pending tasks today?',
                      'Compare QuickSort vs MergeSort step by step',
                      'JARVIS, remind me to study Java tomorrow at 7 PM.',
                      'Set an alarm for 6:30 AM on weekdays',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => setInput(prompt)}
                        className="px-3.5 py-2 rounded-xl border border-amber-500/25 bg-black/40 text-xs text-slate-200 hover:border-cyan-400/45 hover:bg-cyan-500/10 text-left transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Windowed History Loader Control for Hundreds of Messages */}
                  {hiddenOlderCount > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pb-2">
                      <button
                        type="button"
                        onClick={loadMoreOlderMessages}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/30 bg-[#07111c]/80 hover:bg-cyan-500/15 text-[11px] text-cyan-200 cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>
                          Show earlier ({Math.min(WINDOW_STEP, hiddenOlderCount)} of {hiddenOlderCount})
                        </span>
                      </button>
                      {hiddenOlderCount > WINDOW_STEP && (
                        <button
                          type="button"
                          onClick={handleLoadAllMessages}
                          className="px-3 py-1.5 rounded-lg border border-white/15 bg-black/40 hover:bg-white/10 text-[11px] text-slate-300 cursor-pointer"
                        >
                          Load all
                        </button>
                      )}
                    </div>
                  )}

                  {renderedMessages.map((m) => (
                    <MemoMessageRow
                      key={m.id}
                      message={m}
                      isCopied={copiedMsgId === m.id}
                      canRegenerate={
                        m.role === 'assistant' && m.id === lastAssistantMsgId && !sending && !isDemo
                      }
                      onCopy={handleCopyMessage}
                      onRegenerate={handleRegenerate}
                      onConfirmActions={handleConfirmActions}
                      onCancelActions={handleCancelActions}
                    />
                  ))}
                </>
              )}

              {/* Live Streaming Assistant Bubble */}
              {sending && (
                <div className="flex flex-col items-start">
                  <div className="flex items-center gap-2 mb-1 px-1 text-cyan-300">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em]">
                      JARVIS
                    </span>
                  </div>

                  {streamingContent ? (
                    <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed bg-[#070f18]/92 border border-cyan-400/35 text-slate-100">
                      <RichMarkdown content={streamingContent} />
                      <span
                        className="inline-block w-2 h-4 ml-1 align-middle bg-cyan-300/90 animate-pulse rounded-[1px]"
                        aria-hidden="true"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#070f18]/80 border border-cyan-400/20 text-xs text-cyan-200">
                      <ArcReactor size="sm" state="thinking" />
                      <span>{streamStatus}</span>
                    </div>
                  )}

                  {streamingActions.length > 0 && (
                    <div className="mt-2 max-w-[92%] sm:max-w-[85%] w-full rounded-2xl border border-amber-400/30 bg-[#120d0a]/80 p-3 text-xs text-amber-200">
                      Preparing {streamingActions.length} action confirmation(s)...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Floating Scroll-to-Latest Button */}
            {showScrollBottom && (
              <button
                type="button"
                onClick={jumpToLatest}
                className="absolute right-4 bottom-24 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-cyan-400/50 bg-[#06111c]/92 hover:bg-cyan-500/20 text-xs font-semibold text-cyan-100 shadow-[0_8px_24px_rgba(0,0,0,0.65)] backdrop-blur-md transition-colors cursor-pointer"
                aria-label="Scroll to latest message"
              >
                {sending && (
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" aria-hidden="true" />
                )}
                <span>{sending ? 'New reply' : 'Latest'}</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Fixed Bottom Composer */}
            <form onSubmit={handleSend} className="p-3.5 sm:p-4 border-t border-white/10 bg-[#070a10]/85 space-y-2.5 shrink-0">
              {(lastMetrics || (contextStats && contextStats.summarizedMessages > 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 px-0.5">
                  <div className="flex items-center gap-2">
                    {lastMetrics && (
                      <span className="tabular-nums text-cyan-300/80">
                        {lastMetrics.ttftMs !== null
                          ? `First token ${(lastMetrics.ttftMs / 1000).toFixed(2)}s · `
                          : ''}
                        Total {(lastMetrics.totalMs / 1000).toFixed(2)}s
                        {lastMetrics.thinkingLevel ? ` · ${lastMetrics.thinkingLevel}` : ''}
                      </span>
                    )}
                  </div>
                  {contextStats && contextStats.summarizedMessages > 0 && (
                    <span className="text-amber-300/75 tabular-nums">
                      Memory compacted: {contextStats.summarizedMessages} earlier msgs
                    </span>
                  )}
                </div>
              )}
              {attachment && (
                <div className="flex items-center justify-between rounded-lg border border-amber-500/25 bg-black/40 px-3 py-1.5 text-xs text-amber-200">
                  <span className="truncate">File ready: {attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-slate-300 hover:text-white ml-2 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.txt,.md,.csv,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file or image"
                  disabled={sending}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-white/15 bg-black/40 text-slate-200 hover:border-amber-400/50 shrink-0 disabled:opacity-45 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  title={listening ? 'Stop voice input' : 'Start voice input'}
                  disabled={sending}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors shrink-0 disabled:opacity-45 cursor-pointer ${
                    listening
                      ? 'border-red-500 bg-red-600/25 text-red-200'
                      : 'border-white/15 bg-black/40 text-cyan-300 hover:border-cyan-400/50'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Ask JARVIS anything (${responseMode} mode)...`}
                  className="stark-input flex-1 min-h-[44px] rounded-xl px-4 text-sm placeholder:text-slate-500"
                />

                {sending ? (
                  <button
                    type="button"
                    onClick={handleStopGeneration}
                    className="min-h-[44px] px-4 rounded-xl bg-red-600/30 hover:bg-red-600/45 border border-red-400/50 text-red-100 font-semibold text-sm flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="hidden sm:inline">Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="stark-btn-primary min-h-[44px] px-4 rounded-xl font-semibold text-sm flex items-center gap-2 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* Personal AI Long-Term Memory Manager */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <form onSubmit={handleSaveMemory} className="stark-panel rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-white">
                {editingMemId !== null ? 'Edit Memory' : 'Add Memory'}
              </h2>
              <p className="text-xs text-slate-300">
                Preferences, routines, decisions, and goals stored here personalize every JARVIS
                session automatically.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
                <select
                  value={memCategory}
                  onChange={(e) => setMemCategory(e.target.value)}
                  className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
                >
                  <option value="goal">Goal</option>
                  <option value="preference">Preference</option>
                  <option value="routine">Routine</option>
                  <option value="plan">Important Plan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Detail</label>
                <textarea
                  rows={3}
                  required
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder="e.g., Protect mornings before 11 AM for deep engineering."
                  className="stark-input w-full rounded-xl p-3 text-sm placeholder:text-slate-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="stark-btn-primary flex-1 min-h-[44px] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  {editingMemId !== null ? 'Update Memory' : 'Save Memory'}
                </button>
                {editingMemId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemId(null);
                      setMemContent('');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-white/15 text-sm text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Transparent Gemini Context Window Architecture Info */}
            <div className="stark-panel-cyan rounded-2xl p-5 text-xs space-y-2">
              <div className="font-display text-base font-bold text-cyan-200">
                Context &amp; Memory Engine
              </div>
              <p className="text-slate-300 leading-relaxed">
                Conversations have <span className="text-white font-semibold">no app message cap</span>.
                The underlying Gemini model supports a finite{' '}
                <span className="text-amber-300 font-mono">1,048,576</span>-token input window; older
                turns are automatically summarized and keyword-retrieved so long sessions stay fast
                and accurate.
              </p>
            </div>
          </div>

          <div className="lg:col-span-2 stark-panel rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
              <h2 className="font-display text-xl font-bold text-white">
                Saved JARVIS Memories ({memories.length})
              </h2>
              {memories.length > 0 && (
                confirmClearMemories ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-red-200">Clear all memories?</span>
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmClearMemories(false);
                        await onClearMemories();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-500 text-white font-semibold cursor-pointer"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearMemories(false)}
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearMemories(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/35 bg-red-950/30 hover:bg-red-900/40 text-xs text-red-200 cursor-pointer self-start sm:self-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All</span>
                  </button>
                )
              )}
            </div>

            {memories.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={memSearch}
                  onChange={(e) => setMemSearch(e.target.value)}
                  placeholder="Filter memories by keyword or category..."
                  className="stark-input w-full min-h-[38px] rounded-xl pl-8 pr-4 text-xs placeholder:text-slate-500"
                />
              </div>
            )}

            <div className="divide-y divide-white/8">
              {filteredMemories.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-300">
                  {memSearch
                    ? 'No memories match your filter.'
                    : 'No memories stored yet. Add your routines or goals so JARVIS adapts to you.'}
                </p>
              ) : (
                filteredMemories.map((mem) => (
                  <div key={mem.id} className="py-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-amber-300 capitalize">
                        {mem.category}
                      </div>
                      <div className="mt-1 text-sm text-slate-100">{mem.content}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemId(mem.id);
                          setMemCategory(mem.category);
                          setMemContent(mem.content);
                        }}
                        className="text-xs text-slate-300 hover:text-amber-300 px-2 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(mem.id)}
                        className="text-xs text-red-400 hover:text-red-300 px-2 py-1 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
