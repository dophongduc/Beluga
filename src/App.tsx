import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUp,
  Brain,
  Calculator,
  Check,
  ChevronRight,
  ChevronsLeft,
  Compass,
  Copy,
  FileText,
  History,
  Languages,
  Lightbulb,
  MessageSquare,
  Network,
  PanelLeftOpen,
  PanelRightOpen,
  PenLine,
  Pencil,
  Settings,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { AIInspectorDrawer, InspectorTab } from './components/AIInspectorDrawer';
import {
  AttachmentButton,
  AttachmentTray,
  MessageAttachments,
  SnippetModal,
} from './components/AttachmentMenu';
import {
  CanvasDocument,
  CanvasIntent,
  CanvasPanel,
  detectCanvasIntent,
  extractCanvasFromAssistant,
} from './components/CanvasPanel';
import { GeometryDiagram } from './components/GeometryDiagram';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MathGeoStudio } from './components/MathGeoStudio';
import { MathBlock, MessageContent } from './components/MessageContent';
import { MiniChatPopup } from './components/MiniChatPopup';
import { ModelDrawer } from './components/ModelDrawer';
import { PixelLogo } from './components/PixelLogo';
import {
  PixelWhale,
  PixelWhalePlayground,
  RoamingPixelWhale,
  WhaleBehavior,
} from './components/PixelWhale';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsDrawer } from './components/SettingsDrawer';
import { TranslatorStudio } from './components/TranslatorStudio';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  buildAttachmentContext,
  createSnippetAttachment,
  extractImageDataUrls,
  readFolderFiles,
  readGenericFile,
  readImageFile,
} from './lib/attachments';
import { playKeyClick, playTeletypeBlip, playTerminalBell } from './lib/audio';
import { summarizeConversationTitle, summarizeInitialPrompt } from './lib/chatTitle';
import { GEOMETRY_EXAMPLES, runGeometry } from './lib/geometryEngine';
import { detectHardwareProfile, rateWebLLMModelFit } from './lib/hardware';
import {
  buildMathSystemPrompt,
  buildTranslationSystemPrompt,
  getLanguageName,
  resolveLanguage,
} from './lib/languages';
import {
  MATH_EXAMPLES,
  runLocalMath,
  tryAutoVerifyMath,
} from './lib/mathEngine';
import {
  ChatApiMessage,
  checkWebLLMCachedModels,
  deleteOllamaModel,
  deleteWebLLMCachedModel,
  getActiveWebLLMModelId,
  interruptWebLLMGeneration,
  listOllamaModels,
  listOpenAICompatModels,
  loadWebLLMModel,
  pullOllamaModel,
  streamOllamaChat,
  streamOpenAICompatChat,
  streamWebLLMChat,
  unloadWebLLMModel,
} from './lib/localEngines';
import {
  WEBLLM_CATALOG,
  resolveWebLLMModelId,
  resolveWebLLMVramMB,
} from './lib/modelCatalog';
import {
  AppSettings,
  ChatAttachment,
  ChatMessage,
  Conversation,
  DownloadProgress,
  EngineKind,
  HardwareProfile,
  OllamaInstalledModel,
  TranslationTone,
  WorkspaceMode,
} from './types/terminal';

const SETTINGS_KEY = 'phosphor_m3_settings_v1';
const CONVERSATIONS_KEY = 'phosphor_conversations_v1';
const ENGINE_PREFS_KEY = 'phosphor_engine_prefs_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accent: 'coral',
  soundEnabled: false,
  fontSize: 15,
  temperature: 0.7,
  systemPrompt:
    'You are a concise, helpful AI assistant. Give clear, accurate answers.',
};

interface EnginePrefs {
  engine: EngineKind;
  ollamaUrl: string;
  openaiUrl: string;
  selectedOllamaModel: string | null;
  selectedOpenaiModel: string | null;
}

const DEFAULT_ENGINE_PREFS: EnginePrefs = {
  engine: 'webllm',
  ollamaUrl: 'http://127.0.0.1:11434',
  openaiUrl: 'http://127.0.0.1:1234/v1',
  selectedOllamaModel: null,
  selectedOpenaiModel: null,
};

const SLASH_COMMANDS = [
  { cmd: '/help', desc: 'List available commands' },
  { cmd: '/math', desc: 'Exact solver: /math derivative("x^3*sin(x)", "x")' },
  { cmd: '/geo', desc: 'Geometry solver + diagram: /geo triangle((0,0),(7,0),(2,5))' },
  { cmd: '/translate', desc: 'Translate text: /translate vi Hello world' },
  { cmd: '/mode', desc: 'Switch mode: /mode chat | math | translate' },
  { cmd: '/models', desc: 'Open model library and device specs' },
  { cmd: '/specs', desc: 'Show detected WebGPU, CPU, RAM, and storage info' },
  { cmd: '/engine', desc: 'Switch engine: /engine webllm | ollama | server' },
  { cmd: '/pull', desc: 'Pull a model tag, e.g. /pull qwen2.5-math:7b' },
  { cmd: '/connect', desc: 'Connect desktop model server' },
  { cmd: '/settings', desc: 'Open appearance and assistant settings' },
  { cmd: '/system', desc: 'Update system prompt: /system <instructions>' },
  { cmd: '/history', desc: 'Browse saved chats' },
  { cmd: '/thinking', desc: 'Open Thinking AI reasoning viewer' },
  { cmd: '/monitor', desc: 'Open live AI Monitor metrics' },
  { cmd: '/map', desc: 'Open interactive Expert Map' },
  { cmd: '/canvas', desc: 'Open or expand Canvas: /canvas [expand | split | close]' },
  { cmd: '/whale', desc: 'Whale pet: /whale auto | sit | swim | hide | show' },
  { cmd: '/export', desc: 'Export chat: /export md | txt | json' },
  { cmd: '/rename', desc: 'Rename current chat: /rename <new name>' },
  { cmd: '/clear', desc: 'Clear current conversation' },
  { cmd: '/reset', desc: 'Start a new blank chat' },
];

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function createConversation(): Conversation {
  const now = Date.now();
  return {
    id: createId(),
    title: 'New chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Conversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => Array.isArray(c.messages) && c.messages.length > 0);
  } catch {
    return [];
  }
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadJson(SETTINGS_KEY, DEFAULT_SETTINGS);
    try {
      if (!localStorage.getItem('beluga_coral_dark_v1')) {
        localStorage.setItem('beluga_coral_dark_v1', '1');
      }
    } catch {
      // ignore storage errors
    }
    return { ...loaded, theme: 'dark', accent: 'coral' };
  });
  const [enginePrefs, setEnginePrefs] = useState<EnginePrefs>(() =>
    loadJson(ENGINE_PREFS_KEY, DEFAULT_ENGINE_PREFS),
  );
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  activeConvIdRef.current = activeConvId;

  // Navigation & Drawers
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [modelsSection, setModelsSection] = useState<'engine' | 'setup'>('engine');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('thinking');
  const [showThinking, setShowThinking] = useState(true);

  // Side-by-side writing & code Canvas (Chat mode)
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvasExpanded, setCanvasExpanded] = useState(false);
  const [miniChatOpen, setMiniChatOpen] = useState(true);
  const [canvasDoc, setCanvasDoc] = useState<CanvasDocument | null>(null);
  const canvasAutoOpenedIdsRef = useRef<Set<string>>(new Set());
  const canvasPendingIntentRef = useRef<{ msgId: string; intent: CanvasIntent } | null>(null);

  // Live roaming pixel whale companion
  const [whaleVisible, setWhaleVisible] = useState(true);
  const [whaleBehavior, setWhaleBehavior] = useState<WhaleBehavior>('auto');

  // Hardware & Local Engines
  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [cachedWebLLM, setCachedWebLLM] = useState<Record<string, boolean>>({});
  const [loadedWebLLMId, setLoadedWebLLMId] = useState<string | null>(() => getActiveWebLLMModelId());
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);

  // Ollama state
  const [ollamaModels, setOllamaModels] = useState<OllamaInstalledModel[]>([]);
  const [ollamaConnected, setOllamaConnected] = useState<boolean | null>(null);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [ollamaChecking, setOllamaChecking] = useState(false);

  // OpenAI-compatible local server state
  const [openaiModels, setOpenaiModels] = useState<string[]>([]);
  const [openaiConnected, setOpenaiConnected] = useState<boolean | null>(null);
  const [openaiError, setOpenaiError] = useState<string | null>(null);
  const [openaiChecking, setOpenaiChecking] = useState(false);

  // Chat input, attachments & generation state
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [snippetOpen, setSnippetOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [promptHistory, setPromptHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [topbarEditing, setTopbarEditing] = useState(false);
  const [topbarTitleDraft, setTopbarTitleDraft] = useState('');

  // Specialized offline Math & Translation modes
  const [mode, setMode] = useState<WorkspaceMode>('chat');
  const [mathSide, setMathSide] = useState<'math' | 'geometry'>('math');
  const [mathClearSignal, setMathClearSignal] = useState(0);
  const [mathHasMessages, setMathHasMessages] = useState(false);
  const [verifyMathLocally] = useState(true);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('vi');
  const [translationTone, setTranslationTone] = useState<TranslationTone>('natural');
  const [includeTranslationNotes, setIncludeTranslationNotes] = useState(false);

  const chatAbortRef = useRef<AbortController | null>(null);
  const pullAbortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const lastBlipRef = useRef<number>(0);
  const runPromptRef = useRef<
    ((text: string, options?: { modeOverride?: WorkspaceMode; targetLangOverride?: string; attachmentsOverride?: ChatAttachment[] }) => Promise<void>) | null
  >(null);

  const activeConversation = useMemo(
    () => (activeConvId ? conversations.find((c) => c.id === activeConvId) ?? null : null),
    [conversations, activeConvId],
  );
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;

  // Lock Material Design 3 Coral Dark theme on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    root.setAttribute('data-accent', 'coral');
  }, []);

  // Return to blank draft if the active conversation was removed
  useEffect(() => {
    if (activeConvId && !conversations.some((c) => c.id === activeConvId)) {
      activeConvIdRef.current = null;
      setActiveConvId(null);
    }
  }, [conversations, activeConvId]);

  // Persist settings, prefs, and conversations in localStorage only (debounced for 60fps streaming)
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(ENGINE_PREFS_KEY, JSON.stringify(enginePrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [enginePrefs]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const nonEmpty = conversationsRef.current.filter((c) => c.messages.length > 0);
        localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(nonEmpty));
      } catch {
        // Ignore storage quota errors
      }
    }, 480);
    return () => window.clearTimeout(timer);
  }, [conversations]);

  useEffect(() => {
    const flushConversations = () => {
      try {
        const nonEmpty = conversationsRef.current.filter((c) => c.messages.length > 0);
        localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(nonEmpty));
      } catch {
        // Ignore storage quota errors
      }
    };
    window.addEventListener('pagehide', flushConversations);
    window.addEventListener('beforeunload', flushConversations);
    return () => {
      window.removeEventListener('pagehide', flushConversations);
      window.removeEventListener('beforeunload', flushConversations);
      flushConversations();
    };
  }, []);

  // Auto-scroll conversation on new messages, switches, or download progress
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeConvId, activeConversation?.messages, downloadProgress?.progress]);

  // Keyboard shortcuts: Cmd/Ctrl+K for models, Cmd/Ctrl+L to clear, Esc to close sheets
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModelsOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const id = activeConvIdRef.current;
        if (id) {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          activeConvIdRef.current = null;
          setActiveConvId(null);
        }
      } else if (e.key === 'Escape') {
        setModelsOpen(false);
        setSettingsOpen(false);
        setHistoryOpen(false);
        setInspectorOpen(false);
        setSnippetOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Hardware scan on mount
  const scanHardware = useCallback(async () => {
    const profile = await detectHardwareProfile();
    setHardware(profile);

    const idsToCheck = Array.from(
      new Set(WEBLLM_CATALOG.flatMap((m) => (m.idF32 ? [m.id, m.idF32] : [m.id]))),
    );
    const cacheMap = await checkWebLLMCachedModels(idsToCheck);
    setCachedWebLLM(cacheMap);
  }, []);

  useEffect(() => {
    scanHardware();
  }, [scanHardware]);

  const isDownloadingActive = Boolean(downloadProgress?.active);

  const checkOllama = useCallback(async () => {
    setOllamaChecking(true);
    setOllamaError(null);
    try {
      const models = await listOllamaModels(enginePrefs.ollamaUrl);
      setOllamaModels(models);
      setOllamaConnected(true);
      setEnginePrefs((prev) => {
        if (prev.selectedOllamaModel && models.some((m) => m.name === prev.selectedOllamaModel)) {
          return prev;
        }
        return { ...prev, selectedOllamaModel: models[0]?.name ?? null };
      });
    } catch (err) {
      setOllamaConnected(false);
      setOllamaError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Timed out reaching Ollama on localhost. Make sure `ollama serve` is running.'
          : 'Could not reach Ollama at that URL. Ensure Ollama is running and allows this browser origin.',
      );
    } finally {
      setOllamaChecking(false);
    }
  }, [enginePrefs.ollamaUrl]);

  const checkOpenai = useCallback(async () => {
    setOpenaiChecking(true);
    setOpenaiError(null);
    try {
      const models = await listOpenAICompatModels(enginePrefs.openaiUrl);
      setOpenaiModels(models);
      setOpenaiConnected(true);
      setEnginePrefs((prev) => {
        if (prev.selectedOpenaiModel && models.includes(prev.selectedOpenaiModel)) {
          return prev;
        }
        return { ...prev, selectedOpenaiModel: models[0] ?? null };
      });
    } catch (err) {
      setOpenaiConnected(false);
      setOpenaiError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Timed out reaching local server.'
          : 'Could not reach local OpenAI-compatible endpoint. Check that CORS is enabled.',
      );
    } finally {
      setOpenaiChecking(false);
    }
  }, [enginePrefs.openaiUrl]);

  const activeModelId = useMemo(() => {
    if (enginePrefs.engine === 'webllm') return loadedWebLLMId;
    if (enginePrefs.engine === 'ollama') return enginePrefs.selectedOllamaModel;
    return enginePrefs.selectedOpenaiModel;
  }, [enginePrefs.engine, loadedWebLLMId, enginePrefs.selectedOllamaModel, enginePrefs.selectedOpenaiModel]);

  const recommendedWebLLM = useMemo(() => {
    const qwenModels = WEBLLM_CATALOG.filter((m) => m.family === 'Qwen' && !m.coding);
    if (!hardware) return qwenModels.find((m) => m.params === '1.5B') ?? qwenModels[0];
    const shaderF16 = hardware.shaderF16;
    const fits = qwenModels.filter((m) => {
      const rating = rateWebLLMModelFit(resolveWebLLMVramMB(m, shaderF16), hardware);
      return rating === 'recommended' || rating === 'compatible';
    });
    return fits[fits.length - 1] ?? qwenModels[0];
  }, [hardware]);

  const appendMessage = useCallback(
    (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
      const full: ChatMessage = {
        ...msg,
        id: createId(),
        timestamp: Date.now(),
      };
      let targetId = activeConvIdRef.current;
      if (!targetId) {
        const fresh = createConversation();
        targetId = fresh.id;
        activeConvIdRef.current = targetId;
        setActiveConvId(targetId);
        const title =
          msg.role === 'user' ? summarizeInitialPrompt(msg.content, msg.mode) : 'New chat';
        const seeded: Conversation = {
          ...fresh,
          title,
          messages: [full],
          updatedAt: Date.now(),
        };
        setConversations((prev) => [seeded, ...prev]);
        return full.id;
      }

      const resolvedId = targetId;
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === resolvedId);
        if (!exists) {
          const now = Date.now();
          return [
            {
              id: resolvedId,
              title: msg.role === 'user' ? summarizeInitialPrompt(msg.content, msg.mode) : 'New chat',
              createdAt: now,
              updatedAt: now,
              messages: [full],
            },
            ...prev,
          ];
        }
        return prev.map((c) => {
          if (c.id !== resolvedId) return c;
          const nextMessages = [...c.messages, full];
          const shouldAutoTitle =
            !c.customTitle &&
            (msg.role === 'user' && (c.title === 'New chat' || c.title === 'New session' || c.title === 'Quick chat'));
          return {
            ...c,
            messages: nextMessages,
            updatedAt: Date.now(),
            title: shouldAutoTitle
              ? summarizeConversationTitle(nextMessages, c.title)
              : c.title,
          };
        });
      });
      return full.id;
    },
    [],
  );

  const updateMessage = useCallback(
    (msgId: string, updater: (prev: ChatMessage) => ChatMessage) => {
      const targetId = activeConvIdRef.current;
      if (!targetId) return;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId
            ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? updater(m) : m)), updatedAt: Date.now() }
            : c,
        ),
      );
    },
    [],
  );

  const handleLoadWebLLM = useCallback(
    async (modelId: string, label: string) => {
      setEnginePrefs((prev) => ({ ...prev, engine: 'webllm' }));
      setDownloadProgress({
        active: true,
        modelId,
        label,
        progress: 0.02,
        detail: 'Initializing WebGPU engine...',
        engine: 'webllm',
      });
      try {
        await loadWebLLMModel(modelId, (report) => {
          setDownloadProgress({
            active: true,
            modelId,
            label,
            progress: report.progress,
            detail: report.text,
            engine: 'webllm',
          });
        });
        setLoadedWebLLMId(modelId);
        setCachedWebLLM((prev) => ({ ...prev, [modelId]: true }));
        setDownloadProgress(null);
        if (settings.soundEnabled) playTerminalBell();
        appendMessage({
          role: 'system',
          notice: true,
          content: `Loaded ${label} (${modelId}). Weights are cached and ready.`,
        });
        setModelsOpen(false);
        inputRef.current?.focus();
      } catch (err) {
        setDownloadProgress(null);
        appendMessage({
          role: 'system',
          error: true,
          content: `Failed to load ${label}: ${err instanceof Error ? err.message : 'Unknown WebGPU error.'}`,
        });
      }
    },
    [appendMessage, settings.soundEnabled],
  );

  const handleDeleteWebLLM = useCallback(
    async (modelId: string) => {
      try {
        await deleteWebLLMCachedModel(modelId);
        if (loadedWebLLMId === modelId) setLoadedWebLLMId(null);
        setCachedWebLLM((prev) => ({ ...prev, [modelId]: false }));
        appendMessage({
          role: 'system',
          notice: true,
          content: `Removed cached weights for ${modelId}.`,
        });
      } catch (err) {
        appendMessage({
          role: 'system',
          error: true,
          content: `Could not remove cache: ${err instanceof Error ? err.message : 'Unknown error.'}`,
        });
      }
    },
    [appendMessage, loadedWebLLMId],
  );

  const handleUnloadWebLLM = useCallback(async () => {
    await unloadWebLLMModel();
    setLoadedWebLLMId(null);
    appendMessage({
      role: 'system',
      notice: true,
      content: 'Unloaded model from memory. Cached weights remain available.',
    });
  }, [appendMessage]);

  const handlePullOllama = useCallback(
    async (tag: string) => {
      const cleanTag = tag.trim();
      if (!cleanTag) return;
      pullAbortRef.current?.abort();
      const controller = new AbortController();
      pullAbortRef.current = controller;

      setEnginePrefs((prev) => ({ ...prev, engine: 'ollama' }));
      setDownloadProgress({
        active: true,
        modelId: cleanTag,
        label: cleanTag,
        progress: 0,
        detail: 'Contacting local Ollama daemon...',
        engine: 'ollama',
      });

      try {
        await pullOllamaModel(enginePrefs.ollamaUrl, cleanTag, controller.signal, (info) => {
          setDownloadProgress({
            active: true,
            modelId: cleanTag,
            label: cleanTag,
            progress: info.progress,
            detail: info.status,
            engine: 'ollama',
          });
        });
        setDownloadProgress(null);
        await checkOllama();
        setEnginePrefs((prev) => ({ ...prev, selectedOllamaModel: cleanTag }));
        if (settings.soundEnabled) playTerminalBell();
        appendMessage({
          role: 'system',
          notice: true,
          content: `Ollama pulled ${cleanTag}. Selected and ready for offline chat.`,
        });
      } catch (err) {
        setDownloadProgress(null);
        if ((err as Error)?.name === 'AbortError') {
          appendMessage({
            role: 'system',
            notice: true,
            content: `Cancelled pull for ${cleanTag}.`,
          });
          return;
        }
        appendMessage({
          role: 'system',
          error: true,
          content: `Ollama pull failed for ${cleanTag}: ${err instanceof Error ? err.message : 'Check that Ollama is running.'}`,
        });
      }
    },
    [appendMessage, checkOllama, enginePrefs.ollamaUrl, settings.soundEnabled],
  );

  const handleDeleteOllama = useCallback(
    async (tag: string) => {
      try {
        await deleteOllamaModel(enginePrefs.ollamaUrl, tag);
        await checkOllama();
        if (enginePrefs.selectedOllamaModel === tag) {
          setEnginePrefs((prev) => ({ ...prev, selectedOllamaModel: null }));
        }
        appendMessage({
          role: 'system',
          notice: true,
          content: `Removed ${tag} from local Ollama storage.`,
        });
      } catch (err) {
        appendMessage({
          role: 'system',
          error: true,
          content: err instanceof Error ? err.message : 'Could not delete Ollama model.',
        });
      }
    },
    [appendMessage, checkOllama, enginePrefs.ollamaUrl, enginePrefs.selectedOllamaModel],
  );

  const handleExport = useCallback(
    (format: 'md' | 'txt' | 'json') => {
      if (!activeConversation) return;
      let content = '';
      let mime = 'text/plain';
      if (format === 'json') {
        content = JSON.stringify(activeConversation, null, 2);
        mime = 'application/json';
      } else if (format === 'md') {
        content = `# ${activeConversation.title}\n\n${activeConversation.messages
          .map((m) => `### ${m.role === 'user' ? 'User' : m.role === 'assistant' ? m.model || 'Assistant' : 'Notice'}\n\n${m.content}\n`)
          .join('\n')}`;
        mime = 'text/markdown';
      } else {
        content = activeConversation.messages
          .map((m) => `[${new Date(m.timestamp).toLocaleTimeString()}] ${m.role.toUpperCase()}: ${m.content}`)
          .join('\n\n');
      }

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `beluga-chat-${activeConversation.id}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [activeConversation],
  );

  const handleNewChat = useCallback(() => {
    activeConvIdRef.current = null;
    setActiveConvId(null);
    setMode('chat');
    setEditingConvId(null);
    setTopbarEditing(false);
    setMobileNavOpen(false);
    setHistoryOpen(false);
    inputRef.current?.focus();
  }, []);

  const handleSelectConversation = useCallback((id: string) => {
    activeConvIdRef.current = id;
    setActiveConvId(id);
    setMode('chat');
    setEditingConvId(null);
    setTopbarEditing(false);
    setMobileNavOpen(false);
    setHistoryOpen(false);
    setModelsOpen(false);
    setSettingsOpen(false);
    setInspectorOpen(false);
    setCanvasOpen(false);
    window.requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
      if (window.innerWidth >= 1024) {
        inputRef.current?.focus();
      }
    });
  }, []);

  const handleRenameConversation = useCallback((id: string, nextTitle: string) => {
    const clean = nextTitle.trim();
    if (!clean) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: clean, customTitle: true } : c)),
    );
  }, []);

  const handleAutoSummarizeConversation = useCallback((id: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const summary = summarizeConversationTitle(c.messages, c.title);
        return { ...c, title: summary, customTitle: false };
      }),
    );
  }, []);

  const handleDeleteConversation = useCallback((id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvIdRef.current === id) {
      activeConvIdRef.current = null;
      setActiveConvId(null);
    }
    if (editingConvId === id) {
      setEditingConvId(null);
    }
  }, [editingConvId]);

  const handleSlashCommand = useCallback(
    async (raw: string) => {
      const [cmdRaw, ...restParts] = raw.trim().split(/\s+/);
      const cmd = cmdRaw.toLowerCase();
      const arg = restParts.join(' ').trim();

      switch (cmd) {
        case '/help': {
          const lines = SLASH_COMMANDS.map((c) => `  ${c.cmd.padEnd(11, ' ')} ${c.desc}`).join('\n');
          appendMessage({
            role: 'system',
            notice: true,
            content: `Available commands:\n\n${lines}`,
          });
          return true;
        }
        case '/models':
          setModelsOpen(true);
          return true;
        case '/settings':
        case '/display':
          setSettingsOpen(true);
          return true;
        case '/history':
          setHistoryOpen(true);
          return true;
        case '/thinking':
          setInspectorTab('thinking');
          setInspectorOpen(true);
          return true;
        case '/monitor':
          setInspectorTab('monitor');
          setInspectorOpen(true);
          return true;
        case '/map':
          setInspectorTab('map');
          setInspectorOpen(true);
          return true;
        case '/canvas': {
          const sub = arg.toLowerCase();
          if (sub === 'close' || sub === 'off' || sub === 'hide') {
            setCanvasOpen(false);
            setCanvasExpanded(false);
            appendMessage({ role: 'system', notice: true, content: 'Canvas closed.' });
            return true;
          }

          setMode('chat');
          const ensureCanvasDraft = (customTitle?: string) => {
            if (!canvasDoc || customTitle) {
              setCanvasDoc({
                id: `canvas-cmd-${Date.now().toString(36)}`,
                title: customTitle || 'Untitled draft',
                kind: 'document',
                content: '',
                originalContent: '',
                updatedAt: Date.now(),
              });
            }
          };

          if (sub === 'split' || sub === 'collapse' || sub === 'dock') {
            ensureCanvasDraft();
            setCanvasOpen(true);
            setCanvasExpanded(false);
            appendMessage({ role: 'system', notice: true, content: 'Canvas restored to split view.' });
          } else if (sub === 'expand' || sub === 'full' || sub === 'fullscreen') {
            ensureCanvasDraft();
            setCanvasOpen(true);
            setCanvasExpanded(true);
            setMiniChatOpen(true);
          } else if (!arg || sub === 'open' || sub === 'show') {
            ensureCanvasDraft();
            if (!canvasOpen) {
              setCanvasOpen(true);
              appendMessage({
                role: 'system',
                notice: true,
                content: 'Canvas opened. Use /canvas expand for full workspace or /canvas close to hide.',
              });
            } else if (!canvasExpanded) {
              setCanvasExpanded(true);
              setMiniChatOpen(true);
            } else {
              setCanvasExpanded(false);
            }
          } else {
            ensureCanvasDraft(arg);
            setCanvasOpen(true);
            appendMessage({
              role: 'system',
              notice: true,
              content: `Opened Canvas draft "${arg}".`,
            });
          }
          return true;
        }
        case '/whale': {
          const action = arg.toLowerCase();
          if (action === 'hide' || action === 'off') {
            setWhaleVisible(false);
            appendMessage({ role: 'system', notice: true, content: 'Beluga tucked away. Type /whale show anytime.' });
          } else if (action === 'show' || action === 'on') {
            setWhaleVisible(true);
            appendMessage({ role: 'system', notice: true, content: 'Beluga is back!' });
          } else if (action === 'sit' || action === 'bar' || action === 'perch') {
            setWhaleVisible(true);
            setWhaleBehavior('sit');
            appendMessage({ role: 'system', notice: true, content: 'Beluga is now resting on the message bar.' });
          } else if (action === 'swim' || action === 'roam') {
            setWhaleVisible(true);
            setWhaleBehavior('roam');
            appendMessage({ role: 'system', notice: true, content: 'Beluga is swimming freely around the app.' });
          } else {
            setWhaleVisible(true);
            setWhaleBehavior('auto');
            appendMessage({
              role: 'system',
              notice: true,
              content: 'Beluga set to swim and rest on the message bar automatically. Options: auto | sit | swim | hide | show',
            });
          }
          return true;
        }
        case '/clear': {
          const id = activeConvIdRef.current;
          if (id) {
            setConversations((prev) => prev.filter((c) => c.id !== id));
            activeConvIdRef.current = null;
            setActiveConvId(null);
          }
          return true;
        }
        case '/reset':
          handleNewChat();
          return true;
        case '/rename': {
          const id = activeConvIdRef.current;
          if (!id) {
            appendMessage({ role: 'system', notice: true, content: 'Send a message first before renaming this chat.' });
            return true;
          }
          if (arg) {
            handleRenameConversation(id, arg);
            appendMessage({ role: 'system', notice: true, content: `Renamed chat to "${arg}".` });
          } else {
            handleAutoSummarizeConversation(id);
            appendMessage({ role: 'system', notice: true, content: 'Updated chat name from conversation summary.' });
          }
          return true;
        }
        case '/specs': {
          const h = hardware ?? (await detectHardwareProfile());
          setHardware(h);
          appendMessage({
            role: 'system',
            notice: true,
            content: [
              `Device tier: ${h.tierLabel}`,
              `WebGPU: ${h.webGpuSupported ? `Supported (${h.shaderF16 ? 'FP16' : 'FP32'})` : 'Unavailable'}`,
              h.adapterDescription || h.adapterVendor
                ? `GPU: ${[h.adapterVendor, h.adapterArchitecture, h.adapterDescription].filter(Boolean).join(' ')}`
                : null,
              `CPU threads: ${h.hardwareConcurrency ?? 'Unknown'}`,
              `Memory estimate: ${h.deviceMemoryGB !== null ? `${h.deviceMemoryGB} GB+` : 'Not reported'}`,
              `Free browser storage: ${h.storageFreeGB !== null ? `${h.storageFreeGB} GB` : 'Unknown'}`,
              `VRAM budget: ~${(h.estimatedVramBudgetMB / 1024).toFixed(1)} GB`,
              h.tierSummary,
            ]
              .filter(Boolean)
              .join('\n'),
          });
          return true;
        }
        case '/engine': {
          const target = arg.toLowerCase();
          if (target === 'webllm' || target === 'browser' || target === 'webgpu') {
            setEnginePrefs((prev) => ({ ...prev, engine: 'webllm' }));
            appendMessage({ role: 'system', notice: true, content: 'Engine switched to Browser WebGPU.' });
          } else if (target === 'ollama') {
            setEnginePrefs((prev) => ({ ...prev, engine: 'ollama' }));
            appendMessage({ role: 'system', notice: true, content: 'Engine switched to Ollama Local. Probing server...' });
            await checkOllama();
          } else if (target === 'local' || target === 'openai' || target === 'lmstudio') {
            setEnginePrefs((prev) => ({ ...prev, engine: 'openai-local' }));
            appendMessage({ role: 'system', notice: true, content: 'Engine switched to Local Server (OpenAI-compatible).' });
            await checkOpenai();
          } else {
            appendMessage({ role: 'system', notice: true, content: 'Usage: /engine webllm | ollama | local' });
          }
          return true;
        }
        case '/connect':
          if (enginePrefs.engine === 'openai-local') {
            await checkOpenai();
          } else {
            setEnginePrefs((prev) => ({ ...prev, engine: 'ollama' }));
            await checkOllama();
          }
          setModelsOpen(true);
          return true;
        case '/pull':
          if (!arg) {
            appendMessage({ role: 'system', notice: true, content: 'Usage: /pull qwen2.5:3b' });
            return true;
          }
          await handlePullOllama(arg);
          return true;
        case '/theme':
        case '/accent':
          appendMessage({
            role: 'system',
            notice: true,
            content: 'Beluga is locked to the Coral Dark Material 3 theme.',
          });
          return true;
        case '/system':
          if (!arg) {
            appendMessage({ role: 'system', notice: true, content: `Current system prompt:\n${settings.systemPrompt}` });
          } else {
            setSettings((prev) => ({ ...prev, systemPrompt: arg }));
            appendMessage({ role: 'system', notice: true, content: 'System prompt updated.' });
          }
          return true;
        case '/mode': {
          const target = arg.toLowerCase();
          if (target === 'chat' || target === 'math' || target === 'translate') {
            setMode(target);
            appendMessage({
              role: 'system',
              notice: true,
              content:
                target === 'math'
                  ? 'Switched to Math Solver mode (step-by-step LaTeX proofs, geometry plots, and offline mathjs verification).'
                  : target === 'translate'
                    ? `Switched to Translator mode (${getLanguageName(sourceLang)} → ${getLanguageName(targetLang)}).`
                    : 'Switched to Chat mode.',
            });
          } else {
            appendMessage({ role: 'system', notice: true, content: 'Usage: /mode chat | math | translate' });
          }
          return true;
        }
        case '/math': {
          if (!arg) {
            setMode('math');
            appendMessage({
              role: 'system',
              notice: true,
              content: `Math Solver ready. Examples:\n${MATH_EXAMPLES.map((ex) => `  /math ${ex}`).join('\n')}`,
            });
            return true;
          }
          const res = runLocalMath(arg);
          if (res.ok) {
            appendMessage({
              role: 'assistant',
              mode: 'math',
              model: res.diagram ? 'Geometry Engine' : 'CAS (mathjs)',
              content: res.details?.length ? res.details.join('\n') : '',
              mathVerification: {
                label: res.label,
                input: res.input,
                result: res.result,
                latex: res.latex,
                details: res.details,
                diagram: res.diagram,
              },
            });
          } else {
            appendMessage({
              role: 'system',
              error: true,
              content: `Math error: ${res.error || 'Could not evaluate expression.'}`,
            });
          }
          return true;
        }
        case '/geo': {
          if (!arg) {
            setMode('math');
            appendMessage({
              role: 'system',
              notice: true,
              content: [
                'Geometry Solver ready (vector plots + exact invariants). Examples:',
                ...GEOMETRY_EXAMPLES.map((ex) => `  /geo ${ex}`),
              ].join('\n'),
            });
            return true;
          }
          const res = runGeometry(arg) ?? runLocalMath(arg);
          if (res.ok) {
            appendMessage({
              role: 'assistant',
              mode: 'math',
              model: res.diagram ? 'Geometry Engine' : 'CAS (mathjs)',
              content: res.details?.length ? res.details.join('\n') : '',
              mathVerification: {
                label: res.label,
                input: res.input,
                result: res.result,
                latex: res.latex,
                details: res.details,
                diagram: res.diagram,
              },
            });
          } else {
            appendMessage({
              role: 'system',
              error: true,
              content: `Geometry error: ${res.error || 'Could not parse geometry command.'}`,
            });
          }
          return true;
        }
        case '/translate':
        case '/tr': {
          if (!arg) {
            setMode('translate');
            appendMessage({
              role: 'system',
              notice: true,
              content: 'Usage: /translate <language> <text>\nExample: /translate ja Good morning, how are you?',
            });
            return true;
          }
          const [langToken, ...textParts] = arg.split(/\s+/);
          const resolved = resolveLanguage(langToken);
          if (!resolved || resolved.code === 'auto' || textParts.length === 0) {
            appendMessage({
              role: 'system',
              notice: true,
              content: 'Usage: /translate <target language or code> <text>\nCodes: en, vi, zh-Hans, zh-Hant, ja, ko, es, fr, de, ru, ar, hi, th, id',
            });
            return true;
          }
          setMode('translate');
          setTargetLang(resolved.code);
          const textToTranslate = textParts.join(' ');
          await runPromptRef.current?.(textToTranslate, {
            modeOverride: 'translate',
            targetLangOverride: resolved.code,
          });
          return true;
        }
        case '/export': {
          const fmt = arg.toLowerCase();
          if (fmt === 'md' || fmt === 'txt' || fmt === 'json') {
            handleExport(fmt);
            appendMessage({ role: 'system', notice: true, content: `Exported conversation as .${fmt}.` });
          } else {
            handleExport('md');
            appendMessage({ role: 'system', notice: true, content: 'Exported conversation as .md (options: md, txt, json).' });
          }
          return true;
        }
        default:
          appendMessage({
            role: 'system',
            error: true,
            content: `Unknown command "${cmd}". Type /help to see available commands.`,
          });
          return true;
      }
    },
    [
      activeConversation?.id,
      appendMessage,
      canvasDoc,
      canvasExpanded,
      canvasOpen,
      checkOllama,
      checkOpenai,
      enginePrefs.engine,
      handleAutoSummarizeConversation,
      handleExport,
      handleNewChat,
      handlePullOllama,
      handleRenameConversation,
      hardware,
      settings.systemPrompt,
      sourceLang,
      targetLang,
    ],
  );

  const handleStopGeneration = useCallback(() => {
    chatAbortRef.current?.abort();
    if (enginePrefs.engine === 'webllm') {
      interruptWebLLMGeneration();
    }
    setIsGenerating(false);
  }, [enginePrefs.engine]);

  const handleAttachImages = useCallback(
    async (files: File[]) => {
      const added: ChatAttachment[] = [];
      for (const file of files) {
        try {
          added.push(await readImageFile(file));
        } catch (err) {
          appendMessage({
            role: 'system',
            error: true,
            content: err instanceof Error ? err.message : 'Could not attach image.',
          });
        }
      }
      if (added.length) setAttachments((prev) => [...prev, ...added]);
    },
    [appendMessage],
  );

  const handleAttachFiles = useCallback(
    async (files: File[]) => {
      const added: ChatAttachment[] = [];
      for (const file of files) {
        try {
          added.push(await readGenericFile(file));
        } catch (err) {
          appendMessage({
            role: 'system',
            error: true,
            content: err instanceof Error ? err.message : 'Could not attach file.',
          });
        }
      }
      if (added.length) setAttachments((prev) => [...prev, ...added]);
    },
    [appendMessage],
  );

  const handleAttachFolder = useCallback(
    async (fileList: FileList) => {
      try {
        const folderAttachment = await readFolderFiles(fileList);
        setAttachments((prev) => [...prev, folderAttachment]);
      } catch (err) {
        appendMessage({
          role: 'system',
          error: true,
          content: err instanceof Error ? err.message : 'Could not read folder.',
        });
      }
    },
    [appendMessage],
  );

  const runPrompt = useCallback(
    async (
      text: string,
      options?: {
        modeOverride?: WorkspaceMode;
        targetLangOverride?: string;
        attachmentsOverride?: ChatAttachment[];
      },
    ) => {
      const effectiveMode = options?.modeOverride ?? mode;
      const effectiveTargetLang = options?.targetLangOverride ?? targetLang;
      const pendingAttachments = options?.attachmentsOverride ?? [];
      const imageUrls = extractImageDataUrls(pendingAttachments);
      const attachmentContext = buildAttachmentContext(pendingAttachments);

      const displayPrompt =
        text ||
        (pendingAttachments.length === 1
          ? `Analyze ${pendingAttachments[0].name}`
          : `Analyze ${pendingAttachments.length} attachments`);

      const localCheck =
        effectiveMode === 'math' && verifyMathLocally && text ? tryAutoVerifyMath(text) : null;

      if (!activeModelId) {
        appendMessage({
          role: 'user',
          content: displayPrompt,
          mode: effectiveMode,
          attachments: pendingAttachments.length ? pendingAttachments : undefined,
        });
        if (localCheck) {
          appendMessage({
            role: 'assistant',
            mode: 'math',
            model: localCheck.diagram ? 'Geometry Engine' : 'CAS (mathjs)',
            content: localCheck.details?.length
              ? `${localCheck.details.join('\n')}\n\nLoad a model (like Qwen 2.5 Math or Qwen 3) for full step-by-step proofs and word problems.`
              : 'Computed deterministically. Load a model (like Qwen 2.5 Math or Qwen 3) for step-by-step derivations and word problems.',
            mathVerification: {
              label: localCheck.label,
              input: localCheck.input,
              result: localCheck.result,
              latex: localCheck.latex,
              details: localCheck.details,
              diagram: localCheck.diagram,
            },
          });
          return;
        }
        appendMessage({
          role: 'system',
          error: true,
          content:
            effectiveMode === 'translate'
              ? 'No model is loaded yet. Open Models and filter by Translate to download Qwen 2.5 or Qwen 3, or connect a server.'
              : 'No model is loaded yet. Open Models to download a Qwen model into WebGPU or connect a desktop server.',
        });
        setModelsOpen(true);
        return;
      }

      const priorHistory =
        effectiveMode === 'translate'
          ? []
          : (activeConversation?.messages ?? [])
              .filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.error))
              .slice(-20)
              .map((m) => ({
                role: m.role as 'user' | 'assistant',
                content: m.content,
              }));

      appendMessage({
        role: 'user',
        content: displayPrompt,
        mode: effectiveMode,
        attachments: pendingAttachments.length ? pendingAttachments : undefined,
      });

      const assistantMsgId = appendMessage({
        role: 'assistant',
        content: '',
        mode: effectiveMode,
        model: activeModelId,
        engine: enginePrefs.engine,
        mathVerification: localCheck
          ? {
              label: localCheck.label,
              input: localCheck.input,
              result: localCheck.result,
              latex: localCheck.latex,
              details: localCheck.details,
              diagram: localCheck.diagram,
            }
          : undefined,
      });

      const controller = new AbortController();
      chatAbortRef.current = controller;
      setIsGenerating(true);

      // Pop open the side-by-side Canvas automatically for write/code requests in Chat
      if (effectiveMode === 'chat') {
        const intent = detectCanvasIntent(displayPrompt);
        if (intent) {
          canvasPendingIntentRef.current = { msgId: assistantMsgId, intent };
          canvasAutoOpenedIdsRef.current.add(assistantMsgId);
          setCanvasDoc({
            id: `canvas-${assistantMsgId}`,
            messageId: assistantMsgId,
            title: intent.title,
            kind: intent.kind,
            language: intent.kind === 'code' ? intent.language || 'text' : undefined,
            content: '',
            originalContent: '',
            updatedAt: Date.now(),
          });
          setCanvasOpen(true);
        } else {
          canvasPendingIntentRef.current = null;
        }
      }

      const baseSysPrompt =
        effectiveMode === 'math'
          ? buildMathSystemPrompt()
          : effectiveMode === 'translate'
            ? buildTranslationSystemPrompt(sourceLang, effectiveTargetLang, translationTone, includeTranslationNotes)
            : settings.systemPrompt.trim();

      const sysPrompt =
        showThinking && effectiveMode !== 'translate'
          ? `${baseSysPrompt}\n\nWhen reasoning through the question, place your brief step-by-step thinking inside <think>...</think> tags before giving your clear final answer.`
          : baseSysPrompt;

      const effectiveTemp =
        effectiveMode === 'math'
          ? Math.min(settings.temperature, 0.2)
          : effectiveMode === 'translate'
            ? Math.min(settings.temperature, 0.25)
            : settings.temperature;

      const baseUserContent =
        effectiveMode === 'math' && localCheck
          ? `Problem: ${displayPrompt}\n\nVerified symbolic/numerical result: ${localCheck.result}.${
              localCheck.details?.length
                ? `\nComputed invariants:\n${localCheck.details.join('\n')}`
                : ''
            }\nShow the complete step-by-step derivation or geometric proof leading to this result and double-check every step.`
          : displayPrompt;

      const userContent = attachmentContext
        ? `${baseUserContent}\n\n${attachmentContext}`
        : baseUserContent;

      const apiMessages: ChatApiMessage[] = [
        ...(sysPrompt ? [{ role: 'system' as const, content: sysPrompt }] : []),
        ...priorHistory,
        {
          role: 'user',
          content: userContent,
          images: imageUrls.length ? imageUrls : undefined,
        },
      ];

      // RAF-batch token updates to keep UI responsive at high token rates
      let tokenBuffer = '';
      let rafFlushId: number | null = null;
      const flushBufferedTokens = () => {
        if (rafFlushId !== null) {
          window.cancelAnimationFrame(rafFlushId);
          rafFlushId = null;
        }
        if (!tokenBuffer) return;
        const chunk = tokenBuffer;
        tokenBuffer = '';
        updateMessage(assistantMsgId, (prev) => ({
          ...prev,
          content: prev.content + chunk,
        }));
      };

      const onToken = (delta: string) => {
        if (settings.soundEnabled) {
          const now = performance.now();
          if (now - lastBlipRef.current > 48) {
            lastBlipRef.current = now;
            playTeletypeBlip();
          }
        }
        tokenBuffer += delta;
        if (rafFlushId === null) {
          rafFlushId = window.requestAnimationFrame(() => {
            rafFlushId = null;
            flushBufferedTokens();
          });
        }
      };

      try {
        let stats = { tokenCount: 0, durationMs: 1 };
        if (enginePrefs.engine === 'webllm') {
          stats = await streamWebLLMChat({
            messages: apiMessages,
            temperature: effectiveTemp,
            signal: controller.signal,
            onToken,
          });
        } else if (enginePrefs.engine === 'ollama') {
          stats = await streamOllamaChat(enginePrefs.ollamaUrl, activeModelId, {
            messages: apiMessages,
            temperature: effectiveTemp,
            signal: controller.signal,
            onToken,
          });
        } else {
          stats = await streamOpenAICompatChat(enginePrefs.openaiUrl, activeModelId, {
            messages: apiMessages,
            temperature: effectiveTemp,
            signal: controller.signal,
            onToken,
          });
        }

        flushBufferedTokens();
        const tokensPerSec = stats.durationMs > 0 ? +(stats.tokenCount / (stats.durationMs / 1000)).toFixed(1) : undefined;
        const targetConvId = activeConvIdRef.current;
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== targetConvId) return c;
            const updatedMessages = c.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    tokenCount: stats.tokenCount,
                    durationMs: stats.durationMs,
                    tokensPerSec,
                  }
                : m,
            );
            return {
              ...c,
              messages: updatedMessages,
              updatedAt: Date.now(),
              title: c.customTitle ? c.title : summarizeConversationTitle(updatedMessages, c.title),
            };
          }),
        );
      } catch (err) {
        flushBufferedTokens();
        if ((err as Error)?.name === 'AbortError') {
          updateMessage(assistantMsgId, (prev) => ({
            ...prev,
            content: prev.content || '(Generation stopped)',
          }));
        } else {
          updateMessage(assistantMsgId, (prev) => ({
            ...prev,
            error: true,
            content: prev.content
              ? `${prev.content}\n\n[Error: ${err instanceof Error ? err.message : 'Inference failed.'}]`
              : err instanceof Error
                ? err.message
                : 'Model inference failed.',
          }));
        }
      } finally {
        flushBufferedTokens();
        chatAbortRef.current = null;
        setIsGenerating(false);
      }
    },
    [
      activeConversation?.messages,
      activeModelId,
      appendMessage,
      enginePrefs.engine,
      enginePrefs.ollamaUrl,
      enginePrefs.openaiUrl,
      includeTranslationNotes,
      mode,
      settings.soundEnabled,
      settings.systemPrompt,
      settings.temperature,
      showThinking,
      sourceLang,
      targetLang,
      translationTone,
      updateMessage,
      verifyMathLocally,
    ],
  );

  useEffect(() => {
    runPromptRef.current = runPrompt;
  }, [runPrompt]);

  const submitText = useCallback(
    async (rawText: string, pendingAttachments: ChatAttachment[] = []) => {
      const text = rawText.trim();
      if ((!text && pendingAttachments.length === 0) || isGenerating) return;

      if (text) setPromptHistory((prev) => [text, ...prev.slice(0, 49)]);
      setHistoryCursor(-1);

      if (text.startsWith('/') && pendingAttachments.length === 0) {
        await handleSlashCommand(text);
        return;
      }

      await runPrompt(text, { attachmentsOverride: pendingAttachments });
    },
    [handleSlashCommand, isGenerating, runPrompt],
  );

  const handleSubmit = useCallback(async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || isGenerating) return;

    const currentAttachments = attachments;
    setInput('');
    setAttachments([]);
    if (inputRef.current) inputRef.current.style.height = 'auto';

    await submitText(text, currentAttachments);
  }, [attachments, input, isGenerating, submitText]);

  const matchingSlashCommands = useMemo(() => {
    if (!input.startsWith('/') || input.includes(' ')) return [];
    return SLASH_COMMANDS.filter((c) => c.cmd.startsWith(input.toLowerCase()));
  }, [input]);

  const cachedCount = Object.values(cachedWebLLM).filter(Boolean).length;
  const messages = activeConversation?.messages ?? [];
  const isCanvasFullscreen = mode === 'chat' && canvasOpen && Boolean(canvasDoc) && canvasExpanded;

  // Keep side-by-side Canvas synced while streaming and auto-open for substantial code outputs
  useEffect(() => {
    if (mode !== 'chat' || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last.role !== 'assistant' || last.error || !last.content) return;

    const pending =
      canvasPendingIntentRef.current?.msgId === last.id
        ? canvasPendingIntentRef.current.intent
        : null;
    if (!isGenerating && !pending) return;

    const extracted = extractCanvasFromAssistant(last.id, last.content, pending);
    if (!extracted) return;

    if (pending) {
      setCanvasDoc((prev) => {
        if (prev && prev.messageId === last.id && prev.content !== prev.originalContent) {
          return prev;
        }
        return {
          ...extracted,
          title: prev && prev.messageId === last.id ? prev.title : extracted.title,
        };
      });
      if (!isGenerating) {
        canvasPendingIntentRef.current = null;
      }
      return;
    }

    if (!canvasAutoOpenedIdsRef.current.has(last.id) && extracted.kind === 'code') {
      canvasAutoOpenedIdsRef.current.add(last.id);
      setCanvasDoc(extracted);
      setCanvasOpen(true);
    } else if (canvasDoc?.messageId === last.id && isGenerating) {
      setCanvasDoc((prev) => {
        if (!prev || prev.content !== prev.originalContent) return prev;
        return { ...extracted, title: prev.title };
      });
    }
  }, [canvasDoc?.messageId, isGenerating, messages, mode]);

  const handleOpenCodeInCanvas = useCallback((code: string, lang: string) => {
    setCanvasDoc({
      id: `canvas-code-${Date.now().toString(36)}`,
      title: lang ? `${lang.toUpperCase()} Snippet` : 'Code Snippet',
      kind: 'code',
      language: lang || 'text',
      content: code,
      originalContent: code,
      updatedAt: Date.now(),
    });
    setCanvasOpen(true);
  }, []);

  const handleOpenMessageInCanvas = useCallback((msg: ChatMessage) => {
    const extracted = extractCanvasFromAssistant(msg.id, msg.content, {
      kind: 'document',
      title: activeConversation?.title && activeConversation.title !== 'New chat'
        ? activeConversation.title
        : 'Draft',
    });
    if (extracted) {
      setCanvasDoc(extracted);
    } else {
      setCanvasDoc({
        id: `canvas-${msg.id}`,
        messageId: msg.id,
        title: 'Draft',
        kind: 'document',
        content: msg.content,
        originalContent: msg.content,
        updatedAt: Date.now(),
      });
    }
    setCanvasOpen(true);
  }, [activeConversation?.title]);

  const handleOpenModels = useCallback(() => {
    setModelsOpen(true);
  }, []);

  const handleToggleCanvas = useCallback(() => {
    if (canvasOpen) {
      setCanvasOpen(false);
      setCanvasExpanded(false);
      return;
    }
    if (!canvasDoc) {
      setCanvasDoc({
        id: `canvas-blank-${Date.now().toString(36)}`,
        title: 'Untitled draft',
        kind: 'document',
        content: '',
        originalContent: '',
        updatedAt: Date.now(),
      });
    }
    setCanvasOpen(true);
  }, [canvasDoc, canvasOpen]);

  const renderSidebarContent = (isMobile = false) => {
    const modeItems = [
      { id: 'chat', label: 'Chat', icon: MessageSquare },
      { id: 'math', label: 'Math & Geometry', icon: Sigma },
      { id: 'translate', label: 'Translator', icon: Languages },
    ] as const;

    return (
      <div className="flex h-full flex-col overflow-hidden bg-[var(--md-surface-low)] text-[var(--md-on-surface)]">
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <PixelLogo size={24} />
            <span className="font-md-display truncate text-[15px] font-bold tracking-tight text-[var(--md-on-surface)]">
              Beluga
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isMobile) {
                setMobileNavOpen(false);
              } else {
                setSidebarOpen(false);
              }
            }}
            aria-label={isMobile ? 'Close navigation menu' : 'Collapse sidebar'}
            title={isMobile ? 'Close menu' : 'Collapse sidebar'}
            className="apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]"
          >
            {isMobile ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="p-3.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="apple-pill-btn apple-pill-primary flex h-10 w-full items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold"
          >
            <SquarePen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">New chat</span>
          </button>
        </div>

        <div className="px-3 pb-4">
          <div className="type-eyebrow px-3 pb-2 text-[var(--md-on-surface-var)]">
            Workspace
          </div>
          <nav aria-label="Workspace modes" className="space-y-1">
            {modeItems.map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMode(item.id);
                    setMobileNavOpen(false);
                    inputRef.current?.focus();
                  }}
                  className={`apple-pill-btn flex w-full items-center gap-2.5 rounded-full px-3.5 py-2.5 text-left text-[13px] ${
                    active
                      ? 'm3-nav-active font-semibold'
                      : 'border border-transparent text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--md-primary)]' : 'text-[var(--md-on-surface-var)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-3">
          <div className="flex items-center justify-between px-3 pb-2">
            <div className="type-eyebrow text-[var(--md-on-surface-var)] tabular-nums">
              Recent{conversations.length > 0 ? ` · ${conversations.length}` : ''}
            </div>
            {conversations.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHistoryOpen(true);
                  setMobileNavOpen(false);
                }}
                className="text-[11.5px] font-medium text-[var(--md-primary)] transition-opacity hover:opacity-80"
              >
                Manage
              </button>
            )}
          </div>
          <div className="md-scroll flex-1 space-y-1 overflow-y-auto pb-3">
            {conversations.length === 0 ? (
              <div className="px-3 py-2 text-[12px] text-[var(--md-on-surface-var)]">
                No saved chats yet.
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === activeConvId;
                const isEditing = editingConvId === conv.id;
                if (isEditing) {
                  return (
                    <div
                      key={conv.id}
                      className="m3-nav-active flex h-9 items-center gap-1 rounded-full px-2"
                    >
                      <input
                        type="text"
                        value={editingTitle}
                        autoFocus
                        maxLength={80}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleRenameConversation(conv.id, editingTitle);
                            setEditingConvId(null);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingConvId(null);
                          }
                        }}
                        aria-label="Rename chat"
                        className="min-w-0 flex-1 rounded-full bg-[var(--md-surface-low)] px-2.5 py-0.5 text-[12.5px] font-medium text-[var(--md-on-surface)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          handleRenameConversation(conv.id, editingTitle);
                          setEditingConvId(null);
                        }}
                        aria-label="Save chat name"
                        title="Save name"
                        className="apple-pill-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)]"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingConvId(null)}
                        aria-label="Cancel rename"
                        title="Cancel"
                        className="apple-pill-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={conv.id}
                    className={`group flex h-9 items-center gap-0.5 rounded-full px-3.5 transition-colors ${
                      isActive
                        ? 'm3-nav-active font-semibold'
                        : 'border border-transparent text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingConvId(conv.id);
                        setEditingTitle(conv.title);
                      }}
                      title={conv.title}
                      className="min-w-0 flex-1 truncate text-left text-[12.5px]"
                    >
                      {conv.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingConvId(conv.id);
                        setEditingTitle(conv.title);
                      }}
                      aria-label={`Rename ${conv.title}`}
                      title="Rename chat"
                      className="apple-pill-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteConversation(conv.id);
                      }}
                      aria-label={`Delete ${conv.title}`}
                      title="Delete chat"
                      className="apple-pill-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)] group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="shrink-0 space-y-2.5 border-t border-[var(--md-border-subtle)] p-3.5">
          <button
            type="button"
            onClick={() => {
              setModelsOpen(true);
              setMobileNavOpen(false);
            }}
            className="m3-tonal-card m3-lift apple-pill-btn flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-primary)]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold text-[var(--md-on-surface)]">
                {activeModelId ?? 'Select model'}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    activeModelId ? 'bg-[var(--md-success)]' : 'bg-[var(--md-primary)]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {enginePrefs.engine === 'webllm'
                    ? 'WebGPU'
                    : enginePrefs.engine === 'ollama'
                      ? 'Ollama'
                      : 'Server'}{' '}
                  · {cachedCount > 0 ? `${cachedCount} cached` : 'Local'}
                  {!isOnline ? ' · Offline' : ''}
                </span>
              </div>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--md-on-surface-var)]"
              aria-hidden="true"
            />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(true);
                setMobileNavOpen(false);
              }}
              className="apple-glass-subtle apple-pill-btn flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)]"
            >
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(true);
                setMobileNavOpen(false);
              }}
              className="apple-glass-subtle apple-pill-btn flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)]"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setWhaleVisible((v) => !v)}
              aria-label={whaleVisible ? 'Hide beluga' : 'Show beluga'}
              title={whaleVisible ? 'Hide beluga' : 'Show beluga'}
              className={`apple-glass-subtle apple-pill-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--md-surface-container)] ${
                whaleVisible ? 'opacity-100' : 'opacity-45 hover:opacity-85'
              }`}
            >
              <PixelWhale size={20} showSpout={false} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="apple-canvas flex h-full w-full gap-3 overflow-hidden p-2.5 text-[var(--md-on-surface)] sm:p-3.5">
      {sidebarOpen && (
        <aside
          aria-label="Sidebar navigation"
          className="hidden h-full w-[264px] shrink-0 overflow-hidden rounded-3xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] shadow-[var(--md-shadow-1)] lg:block"
        >
          {renderSidebarContent(false)}
        </aside>
      )}

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/65 backdrop-blur-sm lg:hidden">
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="h-full w-[280px] max-w-[85vw] overflow-hidden rounded-r-3xl border-r border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] shadow-[var(--md-shadow-2)]"
          >
            {renderSidebarContent(true)}
          </aside>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />
        </div>
      )}

      <div className="relative flex min-w-0 flex-1 overflow-hidden rounded-3xl border border-[var(--md-border-subtle)] bg-[var(--md-surface)]/55 shadow-[var(--md-shadow-1)]">
        <div
          className={`min-w-0 flex-1 flex-col overflow-hidden ${
            isCanvasFullscreen ? 'hidden' : 'flex'
          }`}
        >
        {/* Floating Apple Pill Topbar inside Chat / Workspace */}
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 pt-2.5 sm:px-4 sm:pt-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  setSidebarOpen(true);
                } else {
                  setMobileNavOpen(true);
                }
              }}
              aria-label="Open navigation sidebar"
              title="Open sidebar"
              className={`apple-pill-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] text-[var(--md-on-surface-var)] shadow-[var(--md-shadow-1)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)] ${
                sidebarOpen ? 'lg:hidden' : ''
              }`}
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>

            {mode === 'math' && (
              <div className="flex min-w-0 items-center gap-1.5">
                <div
                  role="tablist"
                  aria-label="Switch between Math and Geometry"
                  className="apple-glass relative grid h-12 w-52 shrink-0 grid-cols-2 rounded-full p-1.5 text-xs shadow-[var(--md-shadow-2)] sm:w-64"
                >
                  <span
                    aria-hidden="true"
                    className={`apple-pill-active pointer-events-none absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      mathSide === 'geometry' ? 'translate-x-full' : 'translate-x-0'
                    }`}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mathSide === 'math'}
                    onClick={() => setMathSide('math')}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors ${
                      mathSide === 'math'
                        ? 'font-semibold text-[var(--md-primary)]'
                        : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Math</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mathSide === 'geometry'}
                    onClick={() => setMathSide('geometry')}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors ${
                      mathSide === 'geometry'
                        ? 'font-semibold text-[var(--md-primary)]'
                        : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Geometry</span>
                  </button>
                </div>

                {mathHasMessages && (
                  <button
                    type="button"
                    onClick={() => setMathClearSignal((n) => n + 1)}
                    aria-label={`Clear ${mathSide} chat`}
                    title={`Clear ${mathSide} chat`}
                    className="apple-glass apple-pill-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] shadow-[var(--md-shadow-1)] hover:text-[var(--md-error)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {mode === 'chat' && activeConversation && (
              topbarEditing ? (
                <div className="apple-glass flex h-11 min-w-0 max-w-sm flex-1 items-center gap-1.5 rounded-full px-3 shadow-[var(--md-shadow-1)]">
                  <MessageSquare
                    className="h-3.5 w-3.5 shrink-0 text-[var(--md-primary)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={topbarTitleDraft}
                    autoFocus
                    maxLength={80}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setTopbarTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleRenameConversation(activeConversation.id, topbarTitleDraft);
                        setTopbarEditing(false);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setTopbarEditing(false);
                      }
                    }}
                    aria-label="Rename active chat"
                    className="min-w-0 flex-1 rounded-full bg-[var(--md-surface-low)] px-2.5 py-1 text-[13px] font-medium text-[var(--md-on-surface)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      handleRenameConversation(activeConversation.id, topbarTitleDraft);
                      setTopbarEditing(false);
                    }}
                    aria-label="Save chat name"
                    title="Save name"
                    className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)]"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTopbarEditing(false)}
                    aria-label="Cancel rename"
                    title="Cancel"
                    className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="apple-glass group flex h-11 min-w-0 max-w-[260px] items-center gap-1.5 rounded-full pl-3.5 pr-4 shadow-[var(--md-shadow-1)] sm:max-w-[340px]">
                  <MessageSquare
                    className="h-3.5 w-3.5 shrink-0 text-[var(--md-primary)]"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarTitleDraft(activeConversation.title);
                      setTopbarEditing(true);
                    }}
                    aria-label="Rename current chat"
                    title="Rename chat"
                    className="apple-pill-btn flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] opacity-70 transition-opacity hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] group-hover:opacity-100"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarTitleDraft(activeConversation.title);
                      setTopbarEditing(true);
                    }}
                    title={`${activeConversation.title} — click to rename`}
                    className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-[var(--md-on-surface)]"
                  >
                    {activeConversation.title}
                  </button>
                </div>
              )
            )}
          </div>

          <header className="apple-glass md-scroll ml-auto flex h-12 w-fit shrink-0 max-w-full items-center gap-1 overflow-x-auto rounded-full px-2 py-1.5 shadow-[var(--md-shadow-2)]">
            {/* Apple Pill Inspector Controls */}
            <div className="flex shrink-0 items-center gap-1">
              {mode === 'chat' && (
                <button
                  type="button"
                  onClick={handleToggleCanvas}
                  aria-label="Toggle Canvas panel"
                  title="Canvas"
                  className={`apple-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                    canvasOpen
                      ? 'm3-nav-active font-semibold'
                      : 'apple-glass-subtle text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  <PanelRightOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className={canvasOpen ? 'hidden xl:inline' : 'hidden sm:inline'}>Canvas</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setInspectorTab('thinking');
                  setInspectorOpen(true);
                }}
                aria-label="Show Thinking AI"
                title="Thinking AI"
                className={`apple-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                  inspectorOpen && inspectorTab === 'thinking'
                    ? 'm3-nav-active font-semibold'
                    : 'apple-glass-subtle text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className={canvasOpen ? 'hidden xl:inline' : 'hidden md:inline'}>Thinking</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInspectorTab('monitor');
                  setInspectorOpen(true);
                }}
                aria-label="Open Monitor"
                title="Monitor"
                className={`apple-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                  inspectorOpen && inspectorTab === 'monitor'
                    ? 'm3-nav-active font-semibold'
                    : 'apple-glass-subtle text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className={canvasOpen ? 'hidden xl:inline' : 'hidden md:inline'}>Monitor</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInspectorTab('map');
                  setInspectorOpen(true);
                }}
                aria-label="Open Expert Map"
                title="Expert Map"
                className={`apple-pill-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium ${
                  inspectorOpen && inspectorTab === 'map'
                    ? 'm3-nav-active font-semibold'
                    : 'apple-glass-subtle text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Network className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className={canvasOpen ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Expert Map</span>
              </button>

              <PWAInstallButton />
            </div>
          </header>
        </div>

        <main
          ref={scrollRef}
          className={
            mode === 'math'
              ? 'flex flex-1 flex-col overflow-hidden'
              : mode === 'chat' && messages.length === 0
                ? 'md-scroll flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6 sm:px-6'
                : 'md-scroll flex flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6'
          }
          style={{ fontSize: `${settings.fontSize}px` }}
        >
          {mode === 'translate' ? (
            <TranslatorStudio
              sourceLang={sourceLang}
              targetLang={targetLang}
              tone={translationTone}
              includeNotes={includeTranslationNotes}
              onChangeSourceLang={setSourceLang}
              onChangeTargetLang={setTargetLang}
              onChangeTone={setTranslationTone}
              onChangeIncludeNotes={setIncludeTranslationNotes}
              engine={enginePrefs.engine}
              activeModelId={activeModelId}
              ollamaUrl={enginePrefs.ollamaUrl}
              openaiUrl={enginePrefs.openaiUrl}
              temperature={settings.temperature}
              onOpenModels={handleOpenModels}
            />
          ) : mode === 'math' ? (
            <MathGeoStudio
              engine={enginePrefs.engine}
              activeModelId={activeModelId}
              ollamaUrl={enginePrefs.ollamaUrl}
              openaiUrl={enginePrefs.openaiUrl}
              ollamaModels={ollamaModels}
              temperature={settings.temperature}
              showThinking={showThinking}
              side={mathSide}
              onChangeSide={setMathSide}
              clearSignal={mathClearSignal}
              onHasMessagesChange={setMathHasMessages}
              onSelectOllamaModel={(tag) => {
                setEnginePrefs((prev) => ({
                  ...prev,
                  engine: 'ollama',
                  selectedOllamaModel: tag,
                }));
              }}
              onOpenModels={() => {
                setModelsSection('engine');
                setModelsOpen(true);
              }}
              onOpenSetup={() => {
                setModelsSection('setup');
                setModelsOpen(true);
              }}
            />
          ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col space-y-6">
            {!isOnline && (
              <div className="flex justify-center">
                <div className="rounded-full border border-[var(--md-warning)]/30 bg-[var(--md-warning-container)] px-4 py-1.5 text-xs font-medium text-[var(--md-on-warning-container)]">
                  Offline mode active · Using cached models &amp; built-in tools
                </div>
              </div>
            )}

            {/* Inline Download Progress Card */}
            {downloadProgress?.active && (
              <div className="m3-tonal-card mx-auto w-full max-w-3xl space-y-3 rounded-3xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] p-5 text-xs text-[var(--md-on-primary-container)]">
                <div className="flex items-center justify-between gap-4">
                  <span className="truncate text-sm font-semibold">
                    Downloading {downloadProgress.label}
                  </span>
                  <span className="font-md-mono shrink-0 rounded-full bg-[var(--md-surface)] px-3 py-1 font-semibold tabular-nums text-[var(--md-primary)]">
                    {Math.round(downloadProgress.progress * 100)}%
                  </span>
                </div>
                <PixelWhalePlayground
                  progress={downloadProgress.progress}
                  height="sm"
                />
                <div className="flex items-center justify-between gap-4 opacity-90">
                  <span className="font-md-mono truncate">{downloadProgress.detail}</span>
                  {downloadProgress.engine === 'ollama' && (
                    <button
                      type="button"
                      onClick={() => pullAbortRef.current?.abort()}
                      className="apple-pill-btn shrink-0 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-surface)] px-3.5 py-1.5 font-medium text-[var(--md-error)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            )}

            {messages.length === 0 && (
              <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 py-4">
                {/* M3 Coral Hero */}
                <div className="flex flex-col items-start text-left">
                  <h1 className="font-md-display max-w-lg text-[28px] font-bold tracking-tight text-[var(--md-on-surface)] [text-wrap:balance] sm:text-[36px]">
                    Where should we start?
                  </h1>
                  <p className="mt-2.5 max-w-xl text-[14.5px] leading-relaxed text-[var(--md-on-surface-var)]">
                    Private on-device chat, interactive Canvas editing, exact math, and 22-language translation.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-start gap-x-2.5 gap-y-1 text-[12px] text-[var(--md-on-surface-var)] tabular-nums">
                    <span>{hardware?.tierLabel ?? 'Scanning device'}</span>
                    {hardware && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>~{(hardware.estimatedVramBudgetMB / 1024).toFixed(1)} GB VRAM</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{cachedCount} cached</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setModelsOpen(true)}
                      className="font-medium text-[var(--md-primary)] transition-opacity hover:underline hover:opacity-90"
                    >
                      {activeModelId ?? 'Choose model'}
                    </button>
                  </div>
                </div>

                {/* M3 Tonal Workspace Launchers Below Hero */}
                <div
                  className={`grid w-full grid-cols-1 gap-2.5 ${
                    canvasOpen ? '' : 'sm:grid-cols-3'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleToggleCanvas}
                    className="m3-tonal-card m3-lift group flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:border-[var(--accent-border)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-primary)]">
                      <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-[var(--md-on-surface)]">
                        Canvas editor
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--md-on-surface-var)]">
                        Draft prose, code, and live HTML previews side by side.
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--md-on-surface-var)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--md-primary)]"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('math')}
                    className="m3-tonal-card m3-lift group flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:border-[var(--accent-border)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-primary)]">
                      <Sigma className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-[var(--md-on-surface)]">
                        Math &amp; Geometry
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--md-on-surface-var)]">
                        Verify calculus, solve algebra, and plot SVG diagrams.
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--md-on-surface-var)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--md-primary)]"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('translate')}
                    className="m3-tonal-card m3-lift group flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:border-[var(--accent-border)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-primary)]">
                      <Languages className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-[var(--md-on-surface)]">
                        Translator
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-[var(--md-on-surface-var)]">
                        Translate across 22 languages with tone and usage notes.
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--md-on-surface-var)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--md-primary)]"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </section>
            )}

            {/* Message Thread — Material 3 Tonal Cards & Coral Pills */}
            <div className="space-y-5 pb-4">
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="apple-pill-primary max-w-[85%] rounded-3xl px-4.5 py-3 sm:max-w-[76%]">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <MessageAttachments attachments={msg.attachments} />
                        )}
                        <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  );
                }

                if (msg.role === 'system') {
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div
                        className={`type-meta max-w-[92%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 leading-relaxed ${
                          msg.error
                            ? 'border border-[var(--md-error)]/35 bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
                            : 'apple-glass-subtle text-[var(--md-on-surface-var)]'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                const isThisStreaming =
                  isGenerating && messages[messages.length - 1]?.id === msg.id;

                return (
                  <article key={msg.id} className="group flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--md-primary-container)]">
                      <PixelLogo size={20} />
                    </div>

                    <div className="m3-tonal-card min-w-0 flex-1 space-y-2.5 rounded-3xl p-4 sm:p-5">
                      <div className="type-meta flex items-center justify-between gap-2 pb-1 text-[var(--md-on-surface-var)] tabular-nums">
                        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px]">
                          <span className="truncate font-semibold text-[var(--md-primary)]">
                            {msg.model || 'Assistant'}
                          </span>
                          {msg.mode === 'math' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Math &amp; Geometry</span>
                            </>
                          )}
                          {msg.mode === 'translate' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Translator</span>
                            </>
                          )}
                          {msg.tokensPerSec !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-md-mono">{msg.tokensPerSec} tok/s</span>
                            </>
                          )}
                        </div>
                        {msg.content && (
                          <div className="flex shrink-0 items-center gap-1 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            {mode === 'chat' && (
                              <button
                                type="button"
                                onClick={() => handleOpenMessageInCanvas(msg)}
                                className="apple-pill-btn flex items-center gap-1 rounded-full border border-transparent px-2.5 py-1 text-[11.5px] font-medium text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-primary)]"
                              >
                                <PanelRightOpen className="h-3 w-3" aria-hidden="true" />
                                <span>Canvas</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(msg.content).catch(() => {});
                                setCopiedMsgId(msg.id);
                                setTimeout(() => setCopiedMsgId(null), 1500);
                              }}
                              className="apple-pill-btn flex items-center gap-1 rounded-full border border-transparent px-2.5 py-1 text-[11.5px] font-medium text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-on-surface)]"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="h-3 w-3 text-[var(--md-success)]" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Local Math & Geometry Verification Card */}
                      {msg.mathVerification && (
                        <div className="apple-glass-subtle space-y-2.5 rounded-2xl p-4 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                            <span className="font-semibold text-[var(--md-on-surface)]">
                              {msg.mathVerification.label}
                            </span>
                            <span className="text-[11px] text-[var(--md-on-surface-var)]">
                              Built-in CAS
                            </span>
                          </div>
                          {msg.mathVerification.latex ? (
                            <MathBlock tex={msg.mathVerification.latex} />
                          ) : (
                            <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                              {msg.mathVerification.result}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-[var(--md-on-surface)]">
                            <span className="text-[var(--md-on-surface-var)]">Result</span>
                            <code className="font-md-mono apple-pill-active select-all rounded-full px-3 py-0.5 font-semibold text-[var(--md-primary)]">
                              {msg.mathVerification.result}
                            </code>
                          </div>
                          {msg.mathVerification.diagram && (
                            <GeometryDiagram diagram={msg.mathVerification.diagram} />
                          )}
                        </div>
                      )}

                      <div className={msg.error ? 'text-[var(--md-error)]' : 'text-[var(--md-on-surface)]'}>
                        {msg.content ? (
                          <MessageContent
                            content={msg.content}
                            isStreaming={isThisStreaming}
                            defaultShowThinking={showThinking}
                            onOpenInCanvas={mode === 'chat' ? handleOpenCodeInCanvas : undefined}
                          />
                        ) : isThisStreaming ? (
                          <div className="inline-flex items-center gap-2.5 py-1 text-[13px] text-[var(--md-on-surface-var)]">
                            <span className="animate-whale-bob inline-flex">
                              <PixelWhale size={52} interactive showSpout={false} />
                            </span>
                            <span>Thinking…</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
          )}
        </main>

        {/* Material 3 + Apple Pill Floating Composer */}
        {mode === 'chat' && (
        <footer
          className={`shrink-0 px-4 sm:px-6 ${
            messages.length === 0 ? 'pb-6 pt-2 sm:pb-8' : 'pb-4 pt-2'
          }`}
        >
          <div className="mx-auto w-full max-w-3xl space-y-3">

            {matchingSlashCommands.length > 0 && (
              <div className="apple-glass overflow-hidden rounded-2xl p-1.5">
                {matchingSlashCommands.slice(0, 6).map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    onClick={() => {
                      setInput(`${item.cmd} `);
                      inputRef.current?.focus();
                    }}
                    className="apple-pill-btn flex h-9 w-full items-center gap-4 rounded-xl px-3.5 text-left text-xs hover:bg-[var(--md-state-hover)]"
                  >
                    <span className="font-md-mono w-24 shrink-0 font-semibold text-[var(--md-primary)]">
                      {item.cmd}
                    </span>
                    <span className="truncate text-[var(--md-on-surface-var)]">{item.desc}</span>
                  </button>
                ))}
              </div>
            )}

            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleAttachImages(Array.from(e.target.files));
                }
                e.target.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleAttachFiles(Array.from(e.target.files));
                }
                e.target.value = '';
              }}
            />
            <input
              ref={(node) => {
                folderInputRef.current = node;
                if (node) {
                  node.setAttribute('webkitdirectory', '');
                  node.setAttribute('directory', '');
                }
              }}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleAttachFolder(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <AttachmentTray
              attachments={attachments}
              onRemove={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
              onClearAll={() => setAttachments([])}
            />

            <div
              ref={composerRef}
              onDragOver={(e) => {
                if (Array.from(e.dataTransfer.types).includes('Files')) {
                  e.preventDefault();
                  setIsDraggingFiles(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingFiles(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                if (e.dataTransfer.files?.length) {
                  void handleAttachFiles(Array.from(e.dataTransfer.files));
                }
              }}
              className={`accent-focus-ring relative mx-auto flex w-full max-w-3xl flex-col rounded-[28px] border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] p-3 shadow-[var(--md-shadow-2)] transition-colors ${
                isDraggingFiles ? 'accent-drop-ring' : ''
              }`}
            >
              {isDraggingFiles && (
                <div className="m3-nav-active pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[28px] text-sm font-medium">
                  Drop images or files to attach
                </div>
              )}

              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                onPaste={(e) => {
                  const pastedImages = Array.from(e.clipboardData.items)
                    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
                    .map((item) => item.getAsFile())
                    .filter((f): f is File => Boolean(f));
                  if (pastedImages.length > 0) {
                    void handleAttachImages(pastedImages);
                  }
                }}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (settings.soundEnabled) playKeyClick();
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  } else if (e.key === 'ArrowUp' && !input.includes('\n') && promptHistory.length > 0) {
                    const nextIdx = Math.min(promptHistory.length - 1, historyCursor + 1);
                    if (nextIdx !== historyCursor) {
                      setHistoryCursor(nextIdx);
                      setInput(promptHistory[nextIdx]);
                    }
                  } else if (e.key === 'ArrowDown' && !input.includes('\n') && historyCursor >= 0) {
                    const nextIdx = historyCursor - 1;
                    setHistoryCursor(nextIdx);
                    setInput(nextIdx < 0 ? '' : promptHistory[nextIdx]);
                  }
                }}
                placeholder={
                  activeModelId
                    ? 'Message Beluga or type / for commands...'
                    : 'Ask anything or type /help...'
                }
                className="max-h-44 min-h-[44px] w-full resize-none bg-transparent px-2 pt-1 pb-2 text-sm leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
                style={{ fontSize: `${settings.fontSize}px` }}
              />

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2.5">
                  <AttachmentButton
                    disabled={isGenerating}
                    onPickImage={() => imageInputRef.current?.click()}
                    onPickFile={() => fileInputRef.current?.click()}
                    onPickFolder={() => folderInputRef.current?.click()}
                    onOpenSnippet={() => setSnippetOpen(true)}
                  />
                  <span className="hidden text-[11.5px] text-[var(--md-on-surface-var)] sm:inline">
                    Enter to send · / for commands
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {isGenerating ? (
                    <button
                      type="button"
                      onClick={handleStopGeneration}
                      aria-label="Stop generation"
                      className="apple-pill-btn flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-4 text-xs font-semibold text-[var(--md-on-error-container)]"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!input.trim() && attachments.length === 0}
                      onClick={handleSubmit}
                      aria-label="Send message"
                      className="apple-pill-btn apple-pill-primary flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  )}
                </div>
              </div>

              {messages.length === 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--md-border-subtle)] pt-2.5">
                  <span className="type-eyebrow mr-1 px-1 text-[var(--md-on-surface-var)]">
                    Quick start
                  </span>
                  {[
                    {
                      title: 'Summarize text',
                      icon: FileText,
                      onClick: () => {
                        setMode('chat');
                        setInput('Summarize the key takeaways and action items from this text:\n');
                        inputRef.current?.focus();
                      },
                    },
                    {
                      title: 'Draft or rewrite',
                      icon: PenLine,
                      onClick: () => {
                        setMode('chat');
                        setInput('Rewrite this to sound clearer, natural, and concise:\n');
                        inputRef.current?.focus();
                      },
                    },
                    {
                      title: 'Explain simply',
                      icon: Lightbulb,
                      onClick: () => {
                        setMode('chat');
                        setInput('Explain this in simple, everyday language with a quick example:\n');
                        inputRef.current?.focus();
                      },
                    },
                    {
                      title: 'Brainstorm ideas',
                      icon: Sparkles,
                      onClick: () => {
                        setMode('chat');
                        setInput('Help me brainstorm 5 practical ideas for:\n');
                        inputRef.current?.focus();
                      },
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.title}
                        type="button"
                        onClick={card.onClick}
                        className="apple-glass-subtle m3-lift apple-pill-btn flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[11.5px] font-medium text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)]"
                      >
                        <Icon className="h-3 w-3 shrink-0 text-[var(--md-primary)]" aria-hidden="true" />
                        <span>{card.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </footer>
        )}
        </div>

        {/* Single persistent Canvas Panel (side-by-side split on lg+, or full workspace when expanded) */}
        {mode === 'chat' && canvasOpen && canvasDoc && (
          <aside
            aria-label={isCanvasFullscreen ? 'Full Canvas panel' : 'Canvas side panel'}
            className={
              isCanvasFullscreen
                ? 'flex min-w-0 flex-1 flex-col overflow-hidden'
                : 'hidden w-[44%] max-w-[640px] min-w-[330px] shrink-0 flex-col border-l border-[var(--md-border-subtle)] lg:flex'
            }
          >
            <CanvasPanel
              doc={canvasDoc}
              expanded={isCanvasFullscreen}
              showSidebarToggle={isCanvasFullscreen}
              hideSidebarToggleOnDesktop={sidebarOpen}
              onOpenSidebar={() => {
                if (window.innerWidth >= 1024) {
                  setSidebarOpen(true);
                } else {
                  setMobileNavOpen(true);
                }
              }}
              isStreaming={
                isGenerating &&
                Boolean(canvasDoc.messageId) &&
                messages[messages.length - 1]?.id === canvasDoc.messageId
              }
              onChange={(patch) =>
                setCanvasDoc((prev) =>
                  prev ? { ...prev, ...patch, updatedAt: Date.now() } : prev,
                )
              }
              onReset={() =>
                setCanvasDoc((prev) =>
                  prev ? { ...prev, content: prev.originalContent, updatedAt: Date.now() } : prev,
                )
              }
              onToggleExpand={() => {
                setCanvasExpanded((prev) => {
                  const next = !prev;
                  if (next) setMiniChatOpen(true);
                  return next;
                });
              }}
              onClose={() => {
                setCanvasOpen(false);
                setCanvasExpanded(false);
              }}
            />
          </aside>
        )}

        {/* Floating Mini AI Chat Popup when Canvas fills the workspace */}
        {isCanvasFullscreen && (
          <MiniChatPopup
            open={miniChatOpen}
            onToggleOpen={() => setMiniChatOpen((v) => !v)}
            onRestoreSplit={() => setCanvasExpanded(false)}
            messages={messages}
            isGenerating={isGenerating}
            activeModelId={activeModelId}
            onSend={(text) => void submitText(text)}
            onStop={handleStopGeneration}
            slashCommands={SLASH_COMMANDS}
          />
        )}

        {/* Mobile / Tablet Canvas Overlay */}
        {mode === 'chat' && canvasOpen && canvasDoc && !canvasExpanded && (
          <div className="fixed inset-0 z-50 flex flex-col bg-black/70 p-3 backdrop-blur-sm lg:hidden">
            <div className="min-h-0 flex-1 overflow-hidden rounded-3xl border border-[var(--md-border-subtle)] shadow-[var(--md-shadow-2)]">
              <CanvasPanel
                doc={canvasDoc}
                expanded={false}
                isStreaming={
                  isGenerating &&
                  Boolean(canvasDoc.messageId) &&
                  messages[messages.length - 1]?.id === canvasDoc.messageId
                }
                onChange={(patch) =>
                  setCanvasDoc((prev) =>
                    prev ? { ...prev, ...patch, updatedAt: Date.now() } : prev,
                  )
                }
                onReset={() =>
                  setCanvasDoc((prev) =>
                    prev ? { ...prev, content: prev.originalContent, updatedAt: Date.now() } : prev,
                  )
                }
                onToggleExpand={() => {
                  setCanvasExpanded(true);
                  setMiniChatOpen(true);
                }}
                onClose={() => {
                  setCanvasOpen(false);
                  setCanvasExpanded(false);
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Apple Frosted Pill Slide-over Sheets */}
      <ModelDrawer
        open={modelsOpen}
        initialSection={modelsSection}
        onClose={() => {
          setModelsOpen(false);
          setModelsSection('engine');
        }}
        engine={enginePrefs.engine}
        onChangeEngine={(engine) => {
          setEnginePrefs((prev) => ({ ...prev, engine }));
          if (engine === 'ollama' && ollamaConnected === null) checkOllama();
          if (engine === 'openai-local' && openaiConnected === null) checkOpenai();
        }}
        hardware={hardware}
        onRefreshHardware={scanHardware}
        activeModelId={activeModelId}
        cachedWebLLM={cachedWebLLM}
        downloadProgress={downloadProgress}
        onCancelDownload={() => pullAbortRef.current?.abort()}
        onLoadWebLLM={handleLoadWebLLM}
        onDeleteWebLLM={handleDeleteWebLLM}
        onUnloadWebLLM={handleUnloadWebLLM}
        ollamaUrl={enginePrefs.ollamaUrl}
        onChangeOllamaUrl={(ollamaUrl) => setEnginePrefs((prev) => ({ ...prev, ollamaUrl }))}
        ollamaModels={ollamaModels}
        ollamaConnected={ollamaConnected}
        ollamaError={ollamaError}
        ollamaChecking={ollamaChecking}
        onCheckOllama={checkOllama}
        onSelectOllamaModel={(name) => {
          setEnginePrefs((prev) => ({ ...prev, engine: 'ollama', selectedOllamaModel: name }));
          appendMessage({ role: 'system', notice: true, content: `Active Ollama model set to ${name}.` });
          setModelsOpen(false);
          inputRef.current?.focus();
        }}
        onPullOllamaModel={handlePullOllama}
        onDeleteOllamaModel={handleDeleteOllama}
        openaiUrl={enginePrefs.openaiUrl}
        onChangeOpenaiUrl={(openaiUrl) => setEnginePrefs((prev) => ({ ...prev, openaiUrl }))}
        openaiModels={openaiModels}
        openaiConnected={openaiConnected}
        openaiError={openaiError}
        openaiChecking={openaiChecking}
        onCheckOpenai={checkOpenai}
        onSelectOpenaiModel={(modelId) => {
          setEnginePrefs((prev) => ({ ...prev, engine: 'openai-local', selectedOpenaiModel: modelId }));
          appendMessage({ role: 'system', notice: true, content: `Active local server model set to ${modelId}.` });
          setModelsOpen(false);
          inputRef.current?.focus();
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        onResetDefaults={() => setSettings(DEFAULT_SETTINGS)}
        onOpenOfflineSetup={() => {
          setSettingsOpen(false);
          setModelsSection('setup');
          setModelsOpen(true);
        }}
      />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        conversations={conversations}
        activeId={activeConvId ?? ''}
        onSelect={handleSelectConversation}
        onRename={handleRenameConversation}
        onAutoSummarize={handleAutoSummarizeConversation}
        onCreateNew={handleNewChat}
        onDelete={handleDeleteConversation}
        onExport={handleExport}
      />

      <AIInspectorDrawer
        open={inspectorOpen}
        tab={inspectorTab}
        onChangeTab={setInspectorTab}
        onClose={() => setInspectorOpen(false)}
        showThinking={showThinking}
        onToggleShowThinking={() => setShowThinking((v) => !v)}
        messages={messages}
        isGenerating={isGenerating}
        downloadProgress={downloadProgress}
        engine={enginePrefs.engine}
        activeModelId={activeModelId}
        hardware={hardware}
        onRefreshHardware={scanHardware}
        cachedWebLLM={cachedWebLLM}
        ollamaModels={ollamaModels}
        onSwitchMode={(nextMode) => {
          setMode(nextMode);
          inputRef.current?.focus();
        }}
        onOpenModels={() => setModelsOpen(true)}
        onLoadWebLLM={handleLoadWebLLM}
        isOnline={isOnline}
      />

      <SnippetModal
        open={snippetOpen}
        onClose={() => setSnippetOpen(false)}
        onAdd={(title, body) => {
          setAttachments((prev) => [...prev, createSnippetAttachment(title, body)]);
          inputRef.current?.focus();
        }}
      />

      <RoamingPixelWhale
        visible={whaleVisible && mode === 'chat' && !isCanvasFullscreen}
        behavior={whaleBehavior}
        onChangeBehavior={setWhaleBehavior}
        composerRef={composerRef}
        isBusy={isGenerating}
        isDownloading={isDownloadingActive}
      />

    </div>
  );
}
