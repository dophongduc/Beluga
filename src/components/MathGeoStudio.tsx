import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Calculator,
  Check,
  Compass,
  ImagePlus,
  Maximize2,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import {
  buildAttachmentContext,
  extractImageDataUrls,
  readGenericFile,
  readImageFile,
} from '../lib/attachments';
import { GEOMETRY_EXAMPLES, runGeometry } from '../lib/geometryEngine';
import { buildGeometrySystemPrompt, buildMathSystemPrompt } from '../lib/languages';
import {
  ChatApiMessage,
  streamOllamaChat,
  streamOpenAICompatChat,
  streamWebLLMChat,
} from '../lib/localEngines';
import { LocalMathResult, MATH_EXAMPLES, runLocalMath } from '../lib/mathEngine';
import { ChatAttachment, EngineKind, OllamaInstalledModel } from '../types/terminal';
import { AttachmentTray, MessageAttachments } from './AttachmentMenu';
import {
  GeometryArtifact,
  GeometryArtifactCard,
  GeometryArtifactPanel,
  extractGeometryArtifacts,
} from './GeometryArtifactPanel';
import { GeometryDiagram } from './GeometryDiagram';
import { MessageContent } from './MessageContent';
import { PixelWhale } from './PixelWhale';

type StudioSide = 'math' | 'geometry';

const MATH_STORAGE_KEY = 'beluga_math_chat_v2';
const GEO_STORAGE_KEY = 'beluga_geo_chat_v2';
const RECOMMENDED_GEO_MODEL = 'deepseek-r1:1.5b';

interface StudioMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: ChatAttachment[];
  verification?: LocalMathResult | null;
  model?: string;
  error?: boolean;
  timestamp: number;
}

const MATH_STARTERS = [
  { label: 'Solve quadratic', prompt: MATH_EXAMPLES[2] },
  { label: 'Derivative', prompt: MATH_EXAMPLES[0] },
  { label: 'Integral', prompt: MATH_EXAMPLES[1] },
];

const GEO_STARTERS = [
  { label: 'Triangle plot', prompt: GEOMETRY_EXAMPLES[0] },
  { label: 'Two circles', prompt: GEOMETRY_EXAMPLES[1] },
  { label: 'Angle sum proof', prompt: 'Prove that the sum of interior angles in any triangle is 180°.' },
];

interface MathGeoStudioProps {
  engine: EngineKind;
  activeModelId: string | null;
  ollamaUrl: string;
  openaiUrl: string;
  ollamaModels: OllamaInstalledModel[];
  temperature: number;
  showThinking: boolean;
  side?: StudioSide;
  onChangeSide?: (side: StudioSide) => void;
  clearSignal?: number;
  onHasMessagesChange?: (hasMessages: boolean) => void;
  onSelectOllamaModel: (tag: string) => void;
  onOpenModels: () => void;
  onOpenSetup?: () => void;
}

function loadMessages(key: string): StudioMessage[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StudioMessage[];
    return Array.isArray(parsed) ? parsed.slice(-40) : [];
  } catch {
    return [];
  }
}

function saveMessages(key: string, items: StudioMessage[]) {
  try {
    // Strip large inline image data URLs only if quota is exceeded
    localStorage.setItem(key, JSON.stringify(items.slice(-40)));
  } catch {
    try {
      const stripped = items.slice(-24).map((m) => ({
        ...m,
        attachments: m.attachments?.map((a) => ({ ...a, dataUrl: undefined })),
      }));
      localStorage.setItem(key, JSON.stringify(stripped));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const MathGeoStudio: React.FC<MathGeoStudioProps> = ({
  engine,
  activeModelId,
  ollamaUrl,
  openaiUrl,
  ollamaModels,
  temperature,
  showThinking,
  side: controlledSide,
  onChangeSide,
  clearSignal = 0,
  onHasMessagesChange,
  onSelectOllamaModel,
  onOpenModels,
  onOpenSetup,
}) => {
  const [internalSide, setInternalSide] = useState<StudioSide>('math');
  const side = controlledSide ?? internalSide;
  const setSide = onChangeSide ?? setInternalSide;
  const isSideControlled = controlledSide !== undefined;
  const [mathMessages, setMathMessages] = useState<StudioMessage[]>(() =>
    loadMessages(MATH_STORAGE_KEY),
  );
  const [geoMessages, setGeoMessages] = useState<StudioMessage[]>(() =>
    loadMessages(GEO_STORAGE_KEY),
  );
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachNotice, setAttachNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<GeometryArtifact | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const mathScrollRef = useRef<HTMLDivElement | null>(null);
  const geoScrollRef = useRef<HTMLDivElement | null>(null);
  const autoOpenedIdsRef = useRef<Set<string> | null>(null);

  // Seed seen artifact IDs from restored history so old chats stay calm on initial load
  if (autoOpenedIdsRef.current === null) {
    const seeded = new Set<string>();
    for (const msg of geoMessages) {
      if (msg.role === 'assistant' && msg.content) {
        for (const art of extractGeometryArtifacts(msg.id, msg.content)) {
          seeded.add(art.id);
        }
      }
    }
    autoOpenedIdsRef.current = seeded;
  }

  useEffect(() => {
    saveMessages(MATH_STORAGE_KEY, mathMessages);
  }, [mathMessages]);

  useEffect(() => {
    saveMessages(GEO_STORAGE_KEY, geoMessages);
  }, [geoMessages]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Keep active chat scrolled to the newest message
  useEffect(() => {
    const el = side === 'math' ? mathScrollRef.current : geoScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [side, mathMessages, geoMessages]);

  const geoArtifactsByMsgId = useMemo(() => {
    const map = new Map<string, GeometryArtifact[]>();
    for (const msg of geoMessages) {
      if (msg.role === 'assistant' && msg.content) {
        const found = extractGeometryArtifacts(msg.id, msg.content);
        if (found.length > 0) map.set(msg.id, found);
      }
    }
    return map;
  }, [geoMessages]);

  // Auto-open the right-side Artifacts panel once when a new Geometry SVG/HTML artifact arrives
  useEffect(() => {
    if (side !== 'geometry' || !autoOpenedIdsRef.current) return;
    const seen = autoOpenedIdsRef.current;
    let newest: GeometryArtifact | null = null;
    for (let i = geoMessages.length - 1; i >= 0; i -= 1) {
      const msg = geoMessages[i];
      const found = geoArtifactsByMsgId.get(msg.id);
      if (found && found.length > 0) {
        const candidate = found[found.length - 1];
        if (!seen.has(candidate.id)) {
          seen.add(candidate.id);
          newest = candidate;
        }
        break;
      }
    }
    if (newest) {
      setActiveArtifact(newest);
    }
  }, [geoMessages, geoArtifactsByMsgId, side]);

  const hasDeepSeekR1Installed = useMemo(
    () => ollamaModels.some((m) => m.name.toLowerCase().includes('deepseek-r1:1.5b')),
    [ollamaModels],
  );
  const isUsingDeepSeekR1 = Boolean(
    activeModelId && activeModelId.toLowerCase().includes('deepseek-r1'),
  );

  const activeMessages = side === 'math' ? mathMessages : geoMessages;

  const setActiveMessages = useCallback(
    (targetSide: StudioSide, updater: (prev: StudioMessage[]) => StudioMessage[]) => {
      if (targetSide === 'math') {
        setMathMessages(updater);
      } else {
        setGeoMessages(updater);
      }
    },
    [],
  );

  const handleAttachFiles = useCallback(async (files: File[]) => {
    if (!files.length) return;
    setAttachNotice(null);
    const added: ChatAttachment[] = [];
    for (const file of files.slice(0, 6)) {
      try {
        const att = file.type.startsWith('image/')
          ? await readImageFile(file)
          : await readGenericFile(file);
        added.push(att);
      } catch (err) {
        setAttachNotice(err instanceof Error ? err.message : 'Could not attach file.');
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 6));
    }
  }, []);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsGenerating(false);
  }, []);

  const handleClearActive = useCallback(() => {
    handleStop();
    setActiveMessages(side, () => []);
    setAttachNotice(null);
    if (side === 'geometry') {
      setActiveArtifact(null);
    }
  }, [handleStop, setActiveMessages, side]);

  useEffect(() => {
    onHasMessagesChange?.(activeMessages.length > 0);
  }, [activeMessages.length, onHasMessagesChange]);

  const lastClearSignalRef = useRef(clearSignal);
  useEffect(() => {
    if (clearSignal !== lastClearSignalRef.current) {
      lastClearSignalRef.current = clearSignal;
      handleClearActive();
    }
  }, [clearSignal, handleClearActive]);

  const handleUseRecommendedGeoModel = () => {
    if (hasDeepSeekR1Installed) {
      const match = ollamaModels.find((m) => m.name.toLowerCase().includes('deepseek-r1:1.5b'));
      if (match) {
        onSelectOllamaModel(match.name);
        return;
      }
    }
    onOpenModels();
  };

  const handleSend = async (presetText?: string) => {
    const targetSide = side;
    const rawText = (presetText ?? input).trim();
    const pendingAttachments = presetText ? [] : attachments;

    if ((!rawText && pendingAttachments.length === 0) || isGenerating) return;

    const currentHistory = targetSide === 'math' ? mathMessages : geoMessages;
    const imageUrls = extractImageDataUrls(pendingAttachments);
    const attachmentContext = buildAttachmentContext(pendingAttachments);
    const localCheck =
      rawText
        ? targetSide === 'geometry'
          ? runGeometry(rawText) ?? runLocalMath(rawText)
          : runLocalMath(rawText)
        : null;
    const verified = localCheck?.ok ? localCheck : null;

    const userMsg: StudioMessage = {
      id: makeId('u'),
      role: 'user',
      content: rawText || (imageUrls.length > 0 ? 'Solve the problem in this image.' : ''),
      attachments: pendingAttachments.length > 0 ? pendingAttachments : undefined,
      timestamp: Date.now(),
    };

    const assistantId = makeId('a');
    const assistantPlaceholder: StudioMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      verification: verified,
      model: activeModelId || (verified ? 'Built-in solver' : undefined),
      timestamp: Date.now(),
    };

    setActiveMessages(targetSide, (prev) => [...prev, userMsg, assistantPlaceholder]);
    if (!presetText) {
      setInput('');
      setAttachments([]);
      if (inputRef.current) inputRef.current.style.height = 'auto';
    }
    setAttachNotice(null);

    // If no AI model is loaded, still return instant exact math/geometry result cleanly!
    if (!activeModelId) {
      if (verified) {
        const lines = [
          `**${verified.label}**`,
          `Result: \`${verified.result}\``,
          ...(verified.details?.length ? ['', ...verified.details.map((d) => `- ${d}`)] : []),
          '',
          targetSide === 'geometry'
            ? `*Load \`${RECOMMENDED_GEO_MODEL}\` in Models for full step-by-step proofs.*`
            : '*Load a model in Models for step-by-step derivations or image problems.*',
        ];
        setActiveMessages(targetSide, (prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: lines.join('\n') } : m)),
        );
      } else {
        setActiveMessages(targetSide, (prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  error: true,
                  content:
                    targetSide === 'geometry'
                      ? `No model is loaded yet. Open **Models** and select \`${RECOMMENDED_GEO_MODEL}\` for step-by-step geometry proofs, or type a shape like \`triangle((0,0),(7,0),(2,5))\`.`
                      : 'No model is loaded yet. Open **Models** to solve general math or photo problems, or enter an expression like `derivative(x^3 * sin(x), x)`.',
                }
              : m,
          ),
        );
      }
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);

    const sysPrompt =
      targetSide === 'geometry'
        ? buildGeometrySystemPrompt()
        : showThinking
          ? `${buildMathSystemPrompt()}\n\nBriefly reason inside <think>...</think> tags before presenting your final solution.`
          : buildMathSystemPrompt();

    const apiMessages: ChatApiMessage[] = [{ role: 'system', content: sysPrompt }];
    for (const prev of currentHistory.slice(-8)) {
      if (!prev.error && prev.content.trim()) {
        apiMessages.push({
          role: prev.role,
          content: prev.content,
        });
      }
    }

    let userContent = rawText || 'Please solve the problem shown in the attached image step by step.';
    if (verified) {
      userContent += `\n\nVerified exact result: ${verified.result}${
        verified.details?.length ? `\nComputed properties:\n${verified.details.join('\n')}` : ''
      }`;
    }
    if (attachmentContext) {
      userContent += `\n\n${attachmentContext}`;
    }
    if (imageUrls.length > 0 && engine === 'webllm') {
      userContent +=
        '\n\n(Note: the user attached an image, which browser WebGPU models cannot directly view yet. Briefly suggest switching to Ollama with IBM Granite 3.2 Vision 2B (`granite3.2-vision:2b`) to read images offline on low-spec laptops.)';
    }

    apiMessages.push({
      role: 'user',
      content: userContent,
      ...(imageUrls.length > 0 && engine !== 'webllm' ? { images: imageUrls } : {}),
    });

    const effectiveTemp = Math.min(temperature, 0.25);
    let acc = '';
    const onToken = (delta: string) => {
      acc += delta;
      setActiveMessages(targetSide, (prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: acc } : m)),
      );
    };

    try {
      if (engine === 'webllm') {
        await streamWebLLMChat({
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      } else if (engine === 'ollama') {
        await streamOllamaChat(ollamaUrl, activeModelId, {
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      } else {
        await streamOpenAICompatChat(openaiUrl, activeModelId, {
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const errMsg = err instanceof Error ? err.message : 'Generation failed.';
        setActiveMessages(targetSide, (prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, error: true, content: acc || errMsg } : m,
          ),
        );
      }
    } finally {
      abortRef.current = null;
      setIsGenerating(false);
    }
  };

  const renderMessageList = (
    list: StudioMessage[],
    paneSide: StudioSide,
    scrollRef: React.RefObject<HTMLDivElement | null>,
  ) => {
    const isGeo = paneSide === 'geometry';
    const starters = isGeo ? GEO_STARTERS : MATH_STARTERS;

    return (
      <div
        ref={scrollRef}
        className="md-scroll flex-1 overflow-y-auto px-2 py-4 sm:px-4"
        style={
          isGeo
            ? {
                backgroundImage:
                  'radial-gradient(color-mix(in srgb, var(--md-primary) 16%, transparent) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }
            : undefined
        }
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col">
          {list.length === 0 ? (
            <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center space-y-5 py-8 text-center">
              <div className="m3-tonal-card flex h-16 w-16 items-center justify-center rounded-3xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-primary)]">
                {isGeo ? (
                  <Compass className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <Calculator className="h-7 w-7" aria-hidden="true" />
                )}
              </div>

              <div className="max-w-lg space-y-2">
                <h2 className="type-display text-[var(--md-on-surface)]">
                  {isGeo ? 'Geometry' : 'Math'}
                </h2>
                <p className="type-body text-[var(--md-on-surface-var)]">
                  {isGeo
                    ? 'Send a diagram image, ask for a proof, or explore live SVG figures side by side.'
                    : 'Type any math problem or attach a photo to solve it step by step.'}
                </p>
              </div>

              {/* Model recommendation chip on Geometry */}
              {isGeo && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleUseRecommendedGeoModel}
                    className="apple-glass-subtle apple-pill-btn m3-lift inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs text-[var(--md-on-surface)]"
                  >
                    {isUsingDeepSeekR1 ? (
                      <Check className="h-3.5 w-3.5 text-[var(--md-success)]" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-[var(--md-primary)]" aria-hidden="true" />
                    )}
                    <span className="font-md-mono font-semibold">{RECOMMENDED_GEO_MODEL}</span>
                    <span className="text-[var(--md-on-surface-var)]">
                      ·{' '}
                      {isUsingDeepSeekR1
                        ? 'Active'
                        : hasDeepSeekR1Installed
                          ? 'Switch (~1.5 GB RAM)'
                          : 'Best for proofs (~1.5 GB RAM)'}
                    </span>
                  </button>
                  {onOpenSetup && (
                    <button
                      type="button"
                      onClick={onOpenSetup}
                      className="apple-glass-subtle apple-pill-btn m3-lift h-9 rounded-full px-4 text-xs font-medium text-[var(--md-primary)]"
                    >
                      Offline setup
                    </button>
                  )}
                </div>
              )}

              {/* Starter chips */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {starters.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleSend(item.prompt)}
                    className="m3-tonal-card m3-lift apple-pill-btn h-9 rounded-full px-4 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 pb-4">
              {list.map((msg, idx) => {
                const isLastStreaming = isGenerating && idx === list.length - 1 && msg.role === 'assistant';
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] space-y-2 sm:max-w-[75%]">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex justify-end">
                            <MessageAttachments attachments={msg.attachments} />
                          </div>
                        )}
                        {msg.content && (
                          <div className="apple-pill-primary rounded-3xl px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                const geoArtifacts = isGeo ? (geoArtifactsByMsgId.get(msg.id) ?? []) : [];

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="m3-tonal-card mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-primary)]">
                      {isGeo ? (
                        <Compass className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Calculator className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>

                    <div className="m3-tonal-card min-w-0 flex-1 space-y-2.5 rounded-3xl px-5 py-4">
                      {msg.model && (
                        <div className="font-md-mono border-b border-[var(--md-border-subtle)] pb-2 text-[11px] font-semibold text-[var(--md-primary)]">
                          {msg.model}
                        </div>
                      )}

                      {msg.verification?.diagram && (
                        <div className="apple-glass-subtle overflow-hidden rounded-2xl">
                          {isGeo && (
                            <div className="flex h-10 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] px-3.5">
                              <span className="truncate text-xs font-semibold text-[var(--md-on-surface)]">
                                {msg.verification.label || 'Geometry plot'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveArtifact({
                                    id: `${msg.id}-diagram`,
                                    kind: 'diagram',
                                    title: msg.verification?.label || 'Geometry plot',
                                    diagram: msg.verification?.diagram,
                                  })
                                }
                                className="apple-pill-active apple-pill-btn inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--md-primary)]"
                              >
                                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                                Open artifact
                              </button>
                            </div>
                          )}
                          <div className="p-3">
                            <GeometryDiagram diagram={msg.verification.diagram} />
                          </div>
                        </div>
                      )}

                      {msg.verification && !msg.verification.diagram && (
                        <div className="apple-pill-active inline-flex flex-wrap items-center gap-2 rounded-full px-3.5 py-1 text-xs">
                          <span className="font-medium text-[var(--md-on-surface-var)]">Exact</span>
                          <code className="font-md-mono font-semibold text-[var(--md-primary)] select-all">
                            {msg.verification.result}
                          </code>
                        </div>
                      )}

                      <div className={msg.error ? 'text-sm text-[var(--md-error)]' : 'text-[14px] text-[var(--md-on-surface)]'}>
                        {msg.content ? (
                          <MessageContent
                            content={msg.content}
                            isStreaming={isLastStreaming}
                            defaultShowThinking={showThinking || isGeo}
                          />
                        ) : isLastStreaming ? (
                          <div className="font-md-mono inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-var)]">
                            <span className="animate-whale-bob inline-flex">
                              <PixelWhale size={52} showSpout={false} />
                            </span>
                            <span>{isGeo ? 'Reasoning through proof...' : 'Solving...'}</span>
                          </div>
                        ) : null}
                      </div>

                      {geoArtifacts.length > 0 && (
                        <div className="space-y-2.5 pt-0.5">
                          {geoArtifacts.map((art) => (
                            <GeometryArtifactCard
                              key={art.id}
                              artifact={art}
                              active={activeArtifact?.id === art.id}
                              onOpen={setActiveArtifact}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  const showSideArtifact = side === 'geometry' && activeArtifact !== null;

  return (
    <div className="flex h-full min-h-0 flex-1 gap-3">
      <div
        className={`flex h-full min-h-0 min-w-0 flex-1 flex-col px-4 pb-0 sm:px-6 ${
          isSideControlled ? 'pt-1' : 'pt-3'
        }`}
      >
      {!isSideControlled && (
        <div className="flex w-full shrink-0 items-center justify-between gap-2 pb-2">
          <div
            role="tablist"
            aria-label="Switch between Math and Geometry"
            className="apple-glass-subtle relative grid w-64 grid-cols-2 rounded-full p-1 text-xs"
          >
            <span
              aria-hidden="true"
              className={`apple-pill-active pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                side === 'geometry' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              role="tab"
              aria-selected={side === 'math'}
              onClick={() => setSide('math')}
              className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 font-medium transition-colors ${
                side === 'math'
                  ? 'font-semibold text-[var(--md-primary)]'
                  : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              Math
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={side === 'geometry'}
              onClick={() => setSide('geometry')}
              className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 font-medium transition-colors ${
                side === 'geometry'
                  ? 'font-semibold text-[var(--md-primary)]'
                  : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Geometry
            </button>
          </div>

          <div className="flex w-10 shrink-0 justify-end">
            {activeMessages.length > 0 && (
              <button
                type="button"
                onClick={handleClearActive}
                aria-label={`Clear ${side} chat`}
                title={`Clear ${side} chat`}
                className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-error)]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sliding Dual-Pane Viewport: Math <-> Geometry */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          className="flex h-full w-[200%] will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: side === 'geometry' ? 'translate3d(-50%, 0, 0)' : 'translate3d(0, 0, 0)',
          }}
        >
          <div className="flex h-full w-1/2 min-w-0 flex-col">
            {renderMessageList(mathMessages, 'math', mathScrollRef)}
          </div>
          <div className="flex h-full w-1/2 min-w-0 flex-col">
            {renderMessageList(geoMessages, 'geometry', geoScrollRef)}
          </div>
        </div>
      </div>

      {/* Shared Centered M3 Floating Composer */}
      <div className="mx-auto mb-5 w-full max-w-3xl shrink-0 space-y-2 pt-2">
        {attachNotice && (
          <div className="rounded-2xl border border-[var(--md-warning)]/30 bg-[var(--md-warning-container)] px-4 py-2 text-left text-xs text-[var(--md-on-warning-container)]">
            {attachNotice}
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
              void handleAttachFiles(Array.from(e.target.files));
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
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setIsDragging(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleAttachFiles(Array.from(e.dataTransfer.files));
            }
          }}
          className={`apple-glass accent-focus-ring relative flex w-full flex-col rounded-[28px] px-4 py-2.5 transition-all ${
            isDragging ? 'accent-drop-ring' : ''
          }`}
        >
          {isDragging && (
            <div className="m3-nav-active type-ui pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[28px] font-semibold">
              Drop image or file to attach
            </div>
          )}

          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.items)
                .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
                .map((item) => item.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (pasted.length > 0) {
                void handleAttachFiles(pasted);
              }
            }}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={
              side === 'geometry'
                ? 'Ask a geometry proof, type a shape, or upload a diagram...'
                : 'Type a math problem or upload a photo...'
            }
            className="max-h-40 min-h-[40px] w-full resize-none bg-transparent px-1 py-1 text-sm leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => imageInputRef.current?.click()}
                aria-label="Upload problem image"
                title="Upload image"
                className="apple-glass-subtle apple-pill-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)] disabled:opacity-40"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="hidden text-[11px] text-[var(--md-on-surface-var)] sm:inline">
                Enter to solve · Shift+Enter for newline
              </span>
            </div>

            {isGenerating ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop generation"
                className="apple-pill-btn flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-4 text-xs font-semibold text-[var(--md-on-error-container)]"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                disabled={!input.trim() && attachments.length === 0}
                onClick={() => void handleSend()}
                aria-label="Send problem"
                className="apple-pill-primary apple-pill-btn flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span>Solve</span>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Docked right-side Artifacts panel (Desktop split view) */}
      {showSideArtifact && (
        <div className="hidden min-h-0 w-[44%] max-w-[580px] shrink-0 border-l border-[var(--md-border-subtle)] lg:block">
          <GeometryArtifactPanel
            key={activeArtifact.id}
            artifact={activeArtifact}
            onClose={() => setActiveArtifact(null)}
          />
        </div>
      )}

      {/* Mobile slide-over Artifacts preview */}
      {showSideArtifact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm lg:hidden"
          onClick={() => setActiveArtifact(null)}
        >
          <div
            className="h-full max-h-[88vh] w-full max-w-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <GeometryArtifactPanel
              key={activeArtifact.id}
              artifact={activeArtifact}
              onClose={() => setActiveArtifact(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
