import React, { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Clock,
  Copy,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ConjugationTenseBlock,
  QUICK_VERB_PAIRS,
  VerbConjugationResult,
  canConjugateOffline,
  conjugateVerbOffline,
  formatConjugationAsText,
} from '../lib/conjugationEngine';
import { buildConjugationSystemPrompt, getLanguageName } from '../lib/languages';
import {
  streamOllamaChat,
  streamOpenAICompatChat,
  streamWebLLMChat,
} from '../lib/localEngines';
import { EngineKind } from '../types/terminal';
import { MessageContent } from './MessageContent';
import { PixelWhale } from './PixelWhale';

const CONJ_HISTORY_KEY = 'beluga_conjugations_v1';

type TenseFilter =
  | 'all'
  | 'present'
  | 'past'
  | 'perfect'
  | 'future'
  | 'conditional'
  | 'subjunctive'
  | 'imperative';

const TENSE_FILTERS: Array<{ id: TenseFilter; label: string }> = [
  { id: 'all', label: 'All tenses' },
  { id: 'present', label: 'Present' },
  { id: 'past', label: 'Past' },
  { id: 'perfect', label: 'Perfect' },
  { id: 'future', label: 'Future' },
  { id: 'conditional', label: 'Conditional' },
  { id: 'subjunctive', label: 'Subjunctive' },
  { id: 'imperative', label: 'Imperative' },
];

interface ConjugationHistoryEntry {
  id: string;
  lang: string;
  verb: string;
  timestamp: number;
}

interface LegacyHistoryEntry {
  id?: string;
  lang?: string;
  verb?: string;
  langA?: string;
  verbA?: string;
  timestamp?: number;
}

interface VerbConjugatorProps {
  lang: string;
  onChangeLang: (nextLang: string) => void;
  engine: EngineKind;
  activeModelId: string | null;
  ollamaUrl: string;
  openaiUrl: string;
  temperature: number;
  onOpenModels: () => void;
}

function loadHistory(): ConjugationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(CONJ_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LegacyHistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        id: item.id ?? `cj-${Math.random().toString(36).slice(2, 8)}`,
        lang: item.lang ?? item.langA ?? 'en',
        verb: (item.verb ?? item.verbA ?? '').trim(),
        timestamp: item.timestamp ?? Date.now(),
      }))
      .filter((item) => item.verb.length > 0)
      .slice(0, 12);
  } catch {
    return [];
  }
}

function speakText(text: string, langCode: string) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = langCode;
  window.speechSynthesis.speak(utter);
}

interface ConjugationCardProps {
  result: VerbConjugationResult;
  langCode: string;
  filter: TenseFilter;
  canSpeak: boolean;
}

const ConjugationCard: React.FC<ConjugationCardProps> = memo(({
  result,
  langCode,
  filter,
  canSpeak,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const visibleTenses = useMemo(
    () =>
      filter === 'all'
        ? result.tenses
        : result.tenses.filter((t) => t.group === filter),
    [filter, result.tenses],
  );

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };

  const formatRowLine = (pronoun: string, form: string) =>
    pronoun.endsWith("'") ? `${pronoun}${form}` : `${pronoun} ${form}`;

  const renderTenseBlock = (block: ConjugationTenseBlock) => {
    const blockText = [
      block.nativeLabel ? `${block.label} (${block.nativeLabel})` : block.label,
      ...block.rows.map((r) => `  ${formatRowLine(r.pronoun, r.form)}`),
    ].join('\n');

    return (
      <div
        key={block.id}
        className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3"
      >
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] pb-1.5">
          <div className="min-w-0">
            <div className="truncate text-[12px] font-semibold text-[var(--md-on-surface)]">
              {block.label}
            </div>
            {block.nativeLabel && (
              <div className="truncate text-[10.5px] text-[var(--md-on-surface-var)]">
                {block.nativeLabel}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canSpeak && (
              <button
                type="button"
                aria-label={`Listen to ${block.label}`}
                title="Listen"
                onClick={() =>
                  speakText(
                    block.rows
                      .filter((r) => r.form !== '—')
                      .map((r) => formatRowLine(r.pronoun.replace(/[()]/g, ''), r.form))
                      .join(', '),
                    langCode,
                  )
                }
                className="apple-pill-btn flex h-6 w-6 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-primary)]"
              >
                <Volume2 className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              aria-label={`Copy ${block.label}`}
              title="Copy tense"
              onClick={() => handleCopy(block.id, blockText)}
              className="apple-pill-btn flex h-6 w-6 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)]"
            >
              {copiedKey === block.id ? (
                <Check className="h-3 w-3 text-[var(--md-success)]" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <dl className="space-y-1 text-[12.5px]">
          {block.rows.map((row, idx) => (
            <div
              key={`${block.id}-${idx}`}
              className="flex items-baseline justify-between gap-2 rounded-lg px-1.5 py-0.5 hover:bg-[var(--md-state-hover)]"
            >
              <dt className="shrink-0 text-[var(--md-on-surface-var)]">{row.pronoun}</dt>
              <dd className="min-w-0 truncate text-right font-semibold text-[var(--md-on-surface)]">
                {row.form}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  };

  return (
    <article className="m3-tonal-card flex flex-col gap-3 rounded-3xl p-4 sm:p-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--md-border-subtle)] pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-md-mono rounded-full border border-[var(--accent-border)] bg-[var(--md-primary-container)] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--md-on-primary-container)]">
              {getLanguageName(langCode)}
            </span>
            <h2 className="font-md-display truncate text-lg font-bold tracking-tight text-[var(--md-on-surface)]">
              {result.displayTitle}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--md-on-surface-var)]">
            <span>{result.groupLabel}</span>
            {result.auxiliary && (
              <>
                <span aria-hidden="true">·</span>
                <span>Aux: <strong className="text-[var(--md-on-surface)]">{result.auxiliary}</strong></span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Participle: <strong className="text-[var(--md-on-surface)]">{result.pastParticiple}</strong></span>
            {result.gerund && (
              <>
                <span aria-hidden="true">·</span>
                <span>-ing: <strong className="text-[var(--md-on-surface)]">{result.gerund}</strong></span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {canSpeak && (
            <button
              type="button"
              onClick={() => speakText(result.displayTitle, langCode)}
              aria-label={`Listen to ${result.displayTitle}`}
              title="Listen"
              className="apple-pill-active apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleCopy('all', formatConjugationAsText(result))}
            className="apple-pill-active apple-pill-btn flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            {copiedKey === 'all' ? (
              <Check className="h-3 w-3 text-[var(--md-success)]" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{copiedKey === 'all' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Tense Blocks */}
      {visibleTenses.length === 0 ? (
        <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-4 py-6 text-center text-xs text-[var(--md-on-surface-var)]">
          No {filter} form available for this verb in {getLanguageName(langCode)}.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTenses.map(renderTenseBlock)}
        </div>
      )}
    </article>
  );
});

export const VerbConjugator: React.FC<VerbConjugatorProps> = memo(({
  lang,
  onChangeLang,
  engine,
  activeModelId,
  ollamaUrl,
  openaiUrl,
  temperature,
  onOpenModels,
}) => {
  const [verb, setVerb] = useState(() => (lang === 'fr' ? 'parler' : 'speak'));
  const [tenseFilter, setTenseFilter] = useState<TenseFilter>('all');
  const [aiOutput, setAiOutput] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState<ConjugationHistoryEntry[]>(() => loadHistory());

  const abortRef = useRef<AbortController | null>(null);
  const verbInputRef = useRef<HTMLInputElement | null>(null);
  const historyHydratedRef = useRef(false);

  const offlineSupported = canConjugateOffline(lang);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const deferredVerb = useDeferredValue(verb);

  useEffect(() => {
    if (!historyHydratedRef.current) {
      historyHydratedRef.current = true;
      return;
    }
    try {
      localStorage.setItem(CONJ_HISTORY_KEY, JSON.stringify(history.slice(0, 12)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const offlineResult = useMemo(() => {
    const clean = deferredVerb.trim();
    if (!clean || !offlineSupported) return null;
    return conjugateVerbOffline(lang, clean);
  }, [lang, offlineSupported, deferredVerb]);

  const quickVerbs = useMemo(() => {
    if (lang === 'fr') return QUICK_VERB_PAIRS.map((p) => p.fr);
    if (lang === 'en') return QUICK_VERB_PAIRS.map((p) => p.en);
    return [];
  }, [lang]);

  const pushHistory = (targetLang: string, targetVerb: string) => {
    const clean = targetVerb.trim();
    if (!clean) return;
    const entry: ConjugationHistoryEntry = {
      id: `cj-${Date.now().toString(36)}`,
      lang: targetLang,
      verb: clean,
      timestamp: Date.now(),
    };
    setHistory((prev) => {
      const deduped = prev.filter(
        (item) =>
          !(item.lang === entry.lang && item.verb.toLowerCase() === entry.verb.toLowerCase()),
      );
      return [entry, ...deduped].slice(0, 12);
    });
  };

  const handleAskAI = async (overrideVerb?: string) => {
    const query = (overrideVerb ?? verb).trim();
    if (!query || isGenerating) return;

    if (!activeModelId) {
      setAiError(
        `No model is selected yet. Built-in offline conjugation works immediately for English and French, or open Models for ${getLanguageName(lang)} verbs.`,
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAiError(null);
    setAiOutput('');
    setIsGenerating(true);

    const sysPrompt = buildConjugationSystemPrompt(lang, tenseFilter);
    const apiMessages = [
      { role: 'system' as const, content: sysPrompt },
      { role: 'user' as const, content: query },
    ];
    const effectiveTemp = Math.min(temperature, 0.25);

    let accumulated = '';
    let rafId: number | null = null;
    const flushOutput = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setAiOutput(accumulated);
    };
    const onToken = (delta: string) => {
      accumulated += delta;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          setAiOutput(accumulated);
        });
      }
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
      flushOutput();
      pushHistory(lang, query);
    } catch (err) {
      flushOutput();
      if ((err as Error)?.name !== 'AbortError') {
        setAiError(err instanceof Error ? err.message : 'Verb conjugation failed.');
      }
    } finally {
      flushOutput();
      abortRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleRunConjugate = async (overrideVerb?: string) => {
    const clean = (overrideVerb ?? verb).trim();
    if (!clean) return;
    setAiError(null);

    if (offlineSupported) {
      pushHistory(lang, clean);
      return;
    }

    await handleAskAI(clean);
  };

  const handleQuickVerb = (nextVerb: string) => {
    setAiError(null);
    setAiOutput('');
    setVerb(nextVerb);
    pushHistory(lang, nextVerb);
  };

  const placeholder =
    lang === 'fr'
      ? 'Type a French verb (e.g. parler, être, finir...)'
      : lang === 'en'
        ? 'Type an English verb (e.g. speak, go, write...)'
        : `Type a ${getLanguageName(lang)} verb...`;

  return (
    <div className="space-y-4">
      {/* Single Verb Input Card */}
      <div className="m3-tonal-card space-y-3.5 rounded-3xl p-4 sm:p-5">
        <div className="space-y-1.5">
          <label
            htmlFor="conj-verb"
            className="flex items-center justify-between px-1 text-[11.5px] font-semibold text-[var(--md-on-surface-var)]"
          >
            <span>{getLanguageName(lang)} verb</span>
            <span className="text-[10.5px] font-medium text-[var(--md-primary)]">
              {offlineSupported ? 'Instant offline' : 'Uses active model'}
            </span>
          </label>
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3.5 py-2.5 focus-within:border-[var(--md-primary)]">
            <input
              ref={verbInputRef}
              id="conj-verb"
              type="text"
              value={verb}
              onChange={(e) => {
                setVerb(e.target.value);
                if (aiError) setAiError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleRunConjugate();
                }
              }}
              placeholder={placeholder}
              className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
            />
            {verb && (
              <button
                type="button"
                aria-label="Clear verb"
                onClick={() => {
                  setVerb('');
                  setAiOutput('');
                  setAiError(null);
                  verbInputRef.current?.focus();
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-error)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Tense Filter Pills + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--md-border-subtle)] pt-3">
          <div className="md-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {TENSE_FILTERS.map((item) => {
              const active = tenseFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTenseFilter(item.id)}
                  className={`apple-pill-btn shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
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

          <div className="flex shrink-0 items-center gap-2">
            {isGenerating ? (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setIsGenerating(false);
                }}
                className="apple-pill-btn flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-4 text-xs font-semibold text-[var(--md-on-error-container)]"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <>
                {offlineSupported && (
                  <button
                    type="button"
                    disabled={!verb.trim()}
                    onClick={() => void handleAskAI()}
                    title="Ask active model for extra examples and usage notes"
                    className="apple-glass-subtle apple-pill-btn flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)] disabled:opacity-35"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">AI examples</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!verb.trim()}
                  onClick={() => void handleRunConjugate()}
                  className="apple-pill-btn apple-pill-primary flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <span>Conjugate</span>
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quick Starter Verbs (for the selected offline language) */}
      {quickVerbs.length > 0 && (
        <div className="space-y-2">
          <div className="type-eyebrow px-1 text-[var(--md-on-surface-var)]">
            Quick {getLanguageName(lang)} verbs
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickVerbs.map((qVerb) => {
              const isActive = verb.trim().toLowerCase() === qVerb.toLowerCase();
              return (
                <button
                  key={qVerb}
                  type="button"
                  onClick={() => handleQuickVerb(qVerb)}
                  className={`apple-pill-btn rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'm3-nav-active font-semibold'
                      : 'm3-tonal-card m3-lift text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)]'
                  }`}
                >
                  {qVerb}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Offline Conjugation Result */}
      {offlineResult && (
        <ConjugationCard
          result={offlineResult}
          langCode={lang}
          filter={tenseFilter}
          canSpeak={canSpeak}
        />
      )}

      {/* AI Conjugation Output (for non-EN/FR languages or AI examples) */}
      {(aiError || isGenerating || aiOutput) && (
        <div className="m3-tonal-card space-y-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] pb-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--md-primary)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Conjugation · {getLanguageName(lang)}</span>
            </div>
            {aiOutput && (
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(aiOutput).catch(() => {})}
                className="apple-pill-active apple-pill-btn flex h-7 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                Copy
              </button>
            )}
          </div>

          {aiError ? (
            <div className="space-y-3 rounded-2xl border border-[var(--md-error)]/30 bg-[var(--md-error-container)] p-4 text-xs leading-relaxed text-[var(--md-on-error-container)]">
              <p>{aiError}</p>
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
          ) : isGenerating && !aiOutput ? (
            <div className="flex items-center justify-center gap-2.5 py-8 text-xs text-[var(--md-on-surface-var)]">
              <span className="animate-whale-bob inline-flex">
                <PixelWhale size={52} showSpout={false} />
              </span>
              <span>Conjugating...</span>
            </div>
          ) : (
            <div className="text-[13.5px] leading-relaxed text-[var(--md-on-surface)]">
              <MessageContent content={aiOutput} isStreaming={isGenerating} />
            </div>
          )}
        </div>
      )}

      {/* Empty prompt */}
      {!offlineResult && !aiOutput && !aiError && !isGenerating && (
        <div className="m3-tonal-card flex flex-col items-center justify-center gap-2 rounded-3xl px-6 py-10 text-center">
          <BookOpen className="h-6 w-6 text-[var(--md-primary)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--md-on-surface)]">
            {getLanguageName(lang)} verb conjugation
          </p>
          <p className="max-w-md text-xs leading-relaxed text-[var(--md-on-surface-var)]">
            {offlineSupported
              ? `Type any ${getLanguageName(lang)} verb above to see all its tenses instantly offline.`
              : `Type any ${getLanguageName(lang)} verb above and press Conjugate to get its forms using your active model.`}
          </p>
        </div>
      )}

      {/* Recent Conjugations */}
      {history.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <div className="type-eyebrow flex items-center gap-1.5 text-[var(--md-on-surface-var)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recent verbs</span>
            </div>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="apple-pill-btn rounded-full px-3 py-1 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-error)]"
            >
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="m3-tonal-card m3-lift flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeLang(item.lang);
                    setVerb(item.verb);
                    setAiError(null);
                    setAiOutput('');
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="font-md-mono text-[10.5px] font-semibold text-[var(--md-primary)]">
                    {getLanguageName(item.lang)}
                  </div>
                  <div className="truncate text-xs font-medium text-[var(--md-on-surface)]">
                    {item.verb}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label="Delete conjugation history item"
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
    </div>
  );
});
