import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardPaste,
  Clock,
  Copy,
  Languages,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  LANGUAGES,
  LanguageOption,
  TARGET_LANGUAGES,
  buildTranslationSystemPrompt,
  getLanguageName,
} from '../lib/languages';
import {
  streamOllamaChat,
  streamOpenAICompatChat,
  streamWebLLMChat,
} from '../lib/localEngines';
import { EngineKind, TranslationTone } from '../types/terminal';
import { PixelWhale } from './PixelWhale';
import { VerbConjugator } from './VerbConjugator';

const HISTORY_KEY = 'beluga_translations_v1';

interface TranslationEntry {
  id: string;
  sourceLang: string;
  targetLang: string;
  tone: TranslationTone;
  sourceText: string;
  outputText: string;
  timestamp: number;
  tokensPerSec?: number;
}

const TONES: Array<{ id: TranslationTone; label: string }> = [
  { id: 'natural', label: 'Natural' },
  { id: 'formal', label: 'Formal' },
  { id: 'casual', label: 'Casual' },
  { id: 'literal', label: 'Literal' },
  { id: 'technical', label: 'Technical' },
];

const SAMPLE_PHRASES = [
  'Good morning! Could you help me review this document before noon?',
  'Where is the nearest coffee shop with quiet seating?',
  'Thank you for the warm welcome and all your patience today.',
  'Please keep the layout minimal, crisp, and easy to read on mobile.',
];

interface TranslatorStudioProps {
  sourceLang: string;
  targetLang: string;
  tone: TranslationTone;
  includeNotes: boolean;
  onChangeSourceLang: (code: string) => void;
  onChangeTargetLang: (code: string) => void;
  onChangeTone: (tone: TranslationTone) => void;
  onChangeIncludeNotes: (value: boolean) => void;
  engine: EngineKind;
  activeModelId: string | null;
  ollamaUrl: string;
  openaiUrl: string;
  temperature: number;
  onOpenModels: () => void;
}

function loadHistory(): TranslationEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TranslationEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function splitOutputAndNotes(raw: string): { main: string; notes: string | null } {
  const match = raw.match(/\n{1,2}(?:\*{0,2})Notes:(?:\*{0,2})\s*/i);
  if (!match || match.index === undefined) {
    return { main: raw.trim(), notes: null };
  }
  return {
    main: raw.slice(0, match.index).trim(),
    notes: raw.slice(match.index + match[0].length).trim() || null,
  };
}

function getLangBadge(code: string): string {
  if (code === 'zh-Hans') return '简';
  if (code === 'zh-Hant') return '繁';
  return code.toUpperCase();
}

interface LanguagePickerProps {
  id: string;
  label: string;
  value: string;
  options: LanguageOption[];
  align?: 'left' | 'right';
  accent?: 'neutral' | 'primary';
  onChange: (code: string) => void;
}

const LanguagePicker: React.FC<LanguagePickerProps> = memo(({
  id,
  label,
  value,
  options,
  align = 'left',
  accent = 'neutral',
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.code === value) ?? options[0],
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.native.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => searchRef.current?.focus(), 20);
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative min-w-0 flex-1 ${open ? 'z-30' : 'z-10'}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`apple-pill-btn group flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]/40 ${
          open
            ? 'apple-pill-active border-[var(--accent-border)]'
            : 'apple-glass-subtle hover:bg-[var(--md-surface-high)]'
        }`}
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-semibold font-md-mono tracking-tight ${
            selected.code === 'auto' || accent === 'primary'
              ? 'border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
              : 'border border-[var(--md-border-subtle)] bg-[var(--md-surface)] text-[var(--md-on-surface-var)]'
          }`}
          aria-hidden="true"
        >
          {selected.code === 'auto' ? (
            <Sparkles className="h-3.5 w-3.5" />
          ) : (
            getLangBadge(selected.code)
          )}
        </span>

        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold text-[var(--md-on-surface)]">
            {selected.name}
          </span>
          <span className="block truncate text-[11px] text-[var(--md-on-surface-var)]">
            {selected.code === 'auto' ? 'Detect automatically' : selected.native}
          </span>
        </span>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--md-on-surface-var)] transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--md-primary)]' : 'group-hover:text-[var(--md-on-surface)]'
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className={`apple-glass absolute top-[calc(100%+8px)] w-64 rounded-2xl p-2 sm:w-72 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-on-surface-var)]"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language..."
              aria-label={`Search ${label.toLowerCase()}`}
              className="w-full rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] py-1.5 pl-8.5 pr-3 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
            />
          </div>

          <ul
            role="listbox"
            aria-label={label}
            className="md-scroll max-h-64 space-y-0.5 overflow-y-auto pr-0.5"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[var(--md-on-surface-var)]">
                No matching language
              </li>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.code === value;
                return (
                  <li key={opt.code} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.code);
                        setOpen(false);
                      }}
                      className={`apple-pill-btn flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                        isSelected
                          ? 'm3-nav-active font-semibold'
                          : 'm3-state-layer border border-transparent text-[var(--md-on-surface)]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-md-mono text-[10px] font-semibold ${
                          isSelected
                            ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                            : 'border border-[var(--md-border-subtle)] bg-[var(--md-surface)] text-[var(--md-on-surface-var)]'
                        }`}
                        aria-hidden="true"
                      >
                        {opt.code === 'auto' ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          getLangBadge(opt.code)
                        )}
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-xs font-semibold">{opt.name}</span>
                        <span
                          className={`block truncate text-[11px] ${
                            isSelected ? 'opacity-80' : 'text-[var(--md-on-surface-var)]'
                          }`}
                        >
                          {opt.code === 'auto' ? 'Detect automatically' : opt.native}
                        </span>
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
});

export const TranslatorStudio: React.FC<TranslatorStudioProps> = memo(({
  sourceLang,
  targetLang,
  tone,
  includeNotes,
  onChangeSourceLang,
  onChangeTargetLang,
  onChangeTone,
  onChangeIncludeNotes,
  engine,
  activeModelId,
  ollamaUrl,
  openaiUrl,
  temperature,
  onOpenModels,
}) => {
  const [sourceText, setSourceText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [lastSpeed, setLastSpeed] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [swapSpin, setSwapSpin] = useState(false);
  const [toolTab, setToolTab] = useState<'translate' | 'conjugate'>('translate');
  const [conjLang, setConjLang] = useState<string>(() =>
    sourceLang !== 'auto' ? sourceLang : 'en',
  );
  const [history, setHistory] = useState<TranslationEntry[]>(() => loadHistory());

  const abortRef = useRef<AbortController | null>(null);
  const sourceRef = useRef<HTMLTextAreaElement | null>(null);
  const historyHydratedRef = useRef(false);

  useEffect(() => {
    if (!historyHydratedRef.current) {
      historyHydratedRef.current = true;
      return;
    }
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 20)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const wordCount = useMemo(() => {
    const trimmed = sourceText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [sourceText]);

  const parsedOutput = useMemo(() => splitOutputAndNotes(outputText), [outputText]);

  const recentHistoryItems = useMemo(
    () =>
      history.slice(0, 6).map((item) => ({
        item,
        preview: splitOutputAndNotes(item.outputText).main.slice(0, 160),
      })),
    [history],
  );

  const handleChangeConjLang = useCallback((nextLang: string) => {
    setConjLang(nextLang);
  }, []);

  const handleSwap = () => {
    if (sourceLang === 'auto') return;
    setSwapSpin(true);
    window.setTimeout(() => setSwapSpin(false), 260);
    const prevSource = sourceLang;
    onChangeSourceLang(targetLang);
    onChangeTargetLang(prevSource);
    if (parsedOutput.main) {
      setSourceText(parsedOutput.main);
      setOutputText('');
      setErrorMsg(null);
      setLastSpeed(null);
    }
    sourceRef.current?.focus();
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsTranslating(false);
  };

  const handleTranslate = async (overrideText?: string) => {
    const text = (overrideText ?? sourceText).trim();
    if (!text || isTranslating) return;

    if (!activeModelId) {
      setErrorMsg('No model is selected yet. Open Models to pick one and start translating.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setOutputText('');
    setLastSpeed(null);
    setIsTranslating(true);

    const sysPrompt = buildTranslationSystemPrompt(sourceLang, targetLang, tone, includeNotes);
    const apiMessages = [
      { role: 'system' as const, content: sysPrompt },
      { role: 'user' as const, content: text },
    ];
    const effectiveTemp = Math.min(temperature, 0.25);

    let accumulated = '';
    let rafId: number | null = null;
    const flushOutput = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setOutputText(accumulated);
    };
    const onToken = (delta: string) => {
      accumulated += delta;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          setOutputText(accumulated);
        });
      }
    };

    try {
      let stats = { tokenCount: 0, durationMs: 1 };
      if (engine === 'webllm') {
        stats = await streamWebLLMChat({
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      } else if (engine === 'ollama') {
        stats = await streamOllamaChat(ollamaUrl, activeModelId, {
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      } else {
        stats = await streamOpenAICompatChat(openaiUrl, activeModelId, {
          messages: apiMessages,
          temperature: effectiveTemp,
          signal: controller.signal,
          onToken,
        });
      }

      flushOutput();
      const speed =
        stats.durationMs > 0 ? +(stats.tokenCount / (stats.durationMs / 1000)).toFixed(1) : undefined;
      if (speed !== undefined) setLastSpeed(speed);

      if (accumulated.trim()) {
        const entry: TranslationEntry = {
          id: `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          sourceLang,
          targetLang,
          tone,
          sourceText: text,
          outputText: accumulated.trim(),
          timestamp: Date.now(),
          tokensPerSec: speed,
        };
        setHistory((prev) => [entry, ...prev].slice(0, 20));
      }
    } catch (err) {
      flushOutput();
      if ((err as Error)?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'Translation failed.');
      }
    } finally {
      flushOutput();
      abortRef.current = null;
      setIsTranslating(false);
    }
  };

  const handleCopy = () => {
    const content = parsedOutput.main || outputText;
    if (!content) return;
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleSpeak = () => {
    const content = parsedOutput.main || outputText;
    if (!content || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(content);
    utter.lang = targetLang;
    window.speechSynthesis.speak(utter);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSourceText(text);
        setErrorMsg(null);
        sourceRef.current?.focus();
      }
    } catch {
      sourceRef.current?.focus();
    }
  };

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  return (
    <section
      className={`mx-auto flex w-full flex-col gap-5 py-4 sm:py-6 ${
        toolTab === 'conjugate' ? 'max-w-4xl' : 'max-w-3xl'
      }`}
    >
      {/* Studio Header + Mode Pill Switcher */}
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="space-y-1">
          <h1 className="type-display text-[var(--md-on-surface)]">
            {toolTab === 'conjugate' ? 'Verb Conjugator' : 'Translator'}
          </h1>
          <p className="type-body text-[var(--md-on-surface-var)]">
            {toolTab === 'conjugate'
              ? 'Pick one language, type a verb, and see its conjugation instantly.'
              : '22 languages with tone control, pronunciation notes, and instant copy.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Switch between Translator and Verb Conjugator"
          className="apple-glass relative grid h-11 w-64 grid-cols-2 rounded-full p-1 text-xs"
        >
          <span
            aria-hidden="true"
            className={`apple-pill-active pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              toolTab === 'conjugate' ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={toolTab === 'translate'}
            onClick={() => setToolTab('translate')}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors ${
              toolTab === 'translate'
                ? 'font-semibold text-[var(--md-primary)]'
                : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Translate</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={toolTab === 'conjugate'}
            onClick={() => setToolTab('conjugate')}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full font-medium transition-colors ${
              toolTab === 'conjugate'
                ? 'font-semibold text-[var(--md-primary)]'
                : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Conjugate</span>
          </button>
        </div>
      </div>

      {/* Unified Material 3 Language Matrix Card */}
      <div className="m3-tonal-card relative z-20 flex flex-col gap-4 rounded-3xl p-4 sm:p-5">
        {toolTab === 'conjugate' ? (
          <div className="flex items-center gap-3">
            <LanguagePicker
              id="conj-lang"
              label="Verb language"
              value={conjLang}
              options={TARGET_LANGUAGES}
              align="left"
              accent="primary"
              onChange={handleChangeConjLang}
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5">
              <LanguagePicker
                id="tr-source-lang"
                label="Source language"
                value={sourceLang}
                options={LANGUAGES}
                align="left"
                onChange={onChangeSourceLang}
              />

              <button
                type="button"
                aria-label="Swap languages"
                title={sourceLang === 'auto' ? 'Choose a source language to swap' : 'Swap languages'}
                disabled={sourceLang === 'auto'}
                onClick={handleSwap}
                className="apple-pill-active apple-pill-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--md-primary)] transition-transform disabled:opacity-35"
              >
                <ArrowLeftRight
                  className={`h-4 w-4 transition-transform duration-300 ${swapSpin ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              <LanguagePicker
                id="tr-target-lang"
                label="Target language"
                value={targetLang}
                options={TARGET_LANGUAGES}
                align="right"
                accent="primary"
                onChange={onChangeTargetLang}
              />
            </div>

            {/* Tone Pills + Apple Notes Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--md-border-subtle)] pt-3.5">
              <div className="md-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {TONES.map((item) => {
                  const active = tone === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeTone(item.id)}
                      className={`apple-pill-btn whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'm3-nav-active font-semibold'
                          : 'apple-glass-subtle m3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={includeNotes}
                onClick={() => onChangeIncludeNotes(!includeNotes)}
                className="apple-glass-subtle apple-pill-btn flex items-center gap-2.5 rounded-full py-1 pl-3 pr-1.5 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
              >
                <span>Notes</span>
                <span
                  className={`relative inline-flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${
                    includeNotes ? 'bg-[var(--md-primary)]' : 'bg-[var(--md-surface-highest)]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
                      includeNotes ? 'translate-x-4 bg-[var(--md-on-primary)]' : 'translate-x-0 bg-[var(--md-on-surface-var)]'
                    }`}
                  />
                </span>
              </button>
            </div>
          </>
        )}
      </div>

      {toolTab === 'conjugate' ? (
        <VerbConjugator
          lang={conjLang}
          onChangeLang={handleChangeConjLang}
          engine={engine}
          activeModelId={activeModelId}
          ollamaUrl={ollamaUrl}
          openaiUrl={openaiUrl}
          temperature={temperature}
          onOpenModels={onOpenModels}
        />
      ) : (
      <>

      {/* Side-by-Side Dual Desk */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Source Card */}
        <div className="m3-tonal-card flex min-h-[280px] flex-col rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] pb-3">
            <span className="text-xs font-semibold text-[var(--md-on-surface)]">
              {getLanguageName(sourceLang)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePaste}
                className="apple-glass-subtle apple-pill-btn flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
              >
                <ClipboardPaste className="h-3 w-3" aria-hidden="true" />
                Paste
              </button>
              {sourceText && (
                <button
                  type="button"
                  aria-label="Clear source text"
                  onClick={() => {
                    setSourceText('');
                    setOutputText('');
                    setErrorMsg(null);
                    setLastSpeed(null);
                    sourceRef.current?.focus();
                  }}
                  className="apple-glass-subtle apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-error)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <textarea
            ref={sourceRef}
            value={sourceText}
            onChange={(e) => {
              setSourceText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleTranslate();
              }
            }}
            placeholder="Enter or paste text to translate..."
            className="md-scroll min-h-[168px] flex-1 resize-none bg-transparent pt-3.5 text-[14.5px] leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
          />

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--md-border-subtle)] pt-3">
            <span className="font-md-mono text-xs text-[var(--md-on-surface-var)] tabular-nums">
              {sourceText.length} chars · {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
            {isTranslating ? (
              <button
                type="button"
                onClick={handleStop}
                className="apple-pill-btn flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-4 text-xs font-semibold text-[var(--md-on-error-container)]"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                disabled={!sourceText.trim()}
                onClick={() => void handleTranslate()}
                className="apple-pill-btn apple-pill-primary flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span>Translate</span>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Output Card */}
        <div className="m3-tonal-card flex min-h-[280px] flex-col rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate text-xs font-semibold text-[var(--md-primary)]">
                {getLanguageName(targetLang)}
              </span>
              {lastSpeed !== null && (
                <span className="apple-pill-active font-md-mono rounded-full px-2.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--md-on-surface-var)]">
                  {lastSpeed} tok/s
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {canSpeak && parsedOutput.main && (
                <button
                  type="button"
                  onClick={handleSpeak}
                  aria-label="Listen to translation"
                  title="Listen"
                  className="apple-pill-active apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)]"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                disabled={!parsedOutput.main && !outputText}
                onClick={handleCopy}
                className="apple-pill-active apple-pill-btn flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)] disabled:opacity-35"
              >
                {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="md-scroll flex-1 overflow-y-auto pt-3.5">
            {errorMsg ? (
              <div className="space-y-3 rounded-2xl border border-[var(--md-error)]/30 bg-[var(--md-error-container)] p-4 text-xs leading-relaxed text-[var(--md-on-error-container)]">
                <p>{errorMsg}</p>
                {!activeModelId && (
                  <button
                    type="button"
                    onClick={onOpenModels}
                    className="apple-pill-active apple-pill-btn rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Open Models
                  </button>
                )}
              </div>
            ) : isTranslating && !outputText ? (
              <div className="flex h-full min-h-[168px] items-center justify-center gap-2.5 text-xs text-[var(--md-on-surface-var)]">
                <span className="animate-whale-bob inline-flex">
                  <PixelWhale size={68} showSpout={false} />
                </span>
                <span>Translating...</span>
              </div>
            ) : parsedOutput.main || outputText ? (
              <div className="space-y-4">
                <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed text-[var(--md-on-surface)]">
                  {parsedOutput.main || outputText}
                </p>
                {parsedOutput.notes && (
                  <div className="apple-glass-subtle space-y-1 rounded-2xl p-3.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                    <div className="text-xs font-semibold text-[var(--md-primary)]">
                      Notes &amp; pronunciation
                    </div>
                    <p className="whitespace-pre-wrap break-words">{parsedOutput.notes}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[168px] items-center justify-center text-center text-[13px] text-[var(--md-outline)]">
                Translation appears here
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--md-border-subtle)] pt-3 text-xs text-[var(--md-on-surface-var)]">
            <span className="truncate font-md-mono">{activeModelId ?? 'No model selected'}</span>
            <span className="capitalize shrink-0">{tone}</span>
          </div>
        </div>
      </div>

      {/* Quick Starter Phrases */}
      {!sourceText && (
        <div className="space-y-2">
          <div className="type-eyebrow px-1 text-[var(--md-on-surface-var)]">
            Try a phrase
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => {
                  setSourceText(phrase);
                  sourceRef.current?.focus();
                }}
                className="m3-tonal-card m3-lift apple-pill-btn rounded-full px-3.5 py-1.5 text-left text-xs text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)]"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recent Translations */}
      {history.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <div className="type-eyebrow flex items-center gap-1.5 text-[var(--md-on-surface-var)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recent translations</span>
            </div>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="apple-pill-btn rounded-full px-3 py-1 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-error)]"
            >
              Clear
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {recentHistoryItems.map(({ item, preview }) => (
              <div
                key={item.id}
                className="m3-tonal-card m3-lift group flex items-start justify-between gap-2 rounded-2xl p-3.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeSourceLang(item.sourceLang);
                    onChangeTargetLang(item.targetLang);
                    onChangeTone(item.tone);
                    setSourceText(item.sourceText);
                    setOutputText(item.outputText);
                    setErrorMsg(null);
                  }}
                  className="min-w-0 flex-1 text-left space-y-1"
                >
                  <div className="font-md-mono text-[11px] font-semibold text-[var(--md-primary)]">
                    {getLanguageName(item.sourceLang)} → {getLanguageName(item.targetLang)} · {item.tone}
                  </div>
                  <div className="truncate text-xs text-[var(--md-on-surface-var)]">
                    {item.sourceText}
                  </div>
                  <div className="truncate text-xs font-medium text-[var(--md-on-surface)]">
                    {preview}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Delete translation"
                  onClick={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                  className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] opacity-60 hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)] hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      </>
      )}
    </section>
  );
});
