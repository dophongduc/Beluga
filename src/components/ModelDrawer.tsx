import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  HardDrive,
  RefreshCw,
  Server,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DownloadProgress,
  EngineKind,
  HardwareProfile,
  OllamaInstalledModel,
} from '../types/terminal';
import {
  formatBytes,
  formatFitLabel,
  getRecommendedModels,
  rateOllamaModelFit,
  rateWebLLMModelFit,
} from '../lib/hardware';
import {
  OLLAMA_CATALOG,
  WEBLLM_CATALOG,
  resolveWebLLMModelId,
  resolveWebLLMVramMB,
} from '../lib/modelCatalog';
import { getSafePageOrigin, validateLocalEndpointUrl } from '../lib/localEngines';
import { OfflineSetupPanel } from './OfflineSetupPanel';
import { PixelWhale, PixelWhalePlayground } from './PixelWhale';

interface ModelDrawerProps {
  open: boolean;
  initialSection?: 'engine' | 'setup';
  onClose: () => void;
  engine: EngineKind;
  onChangeEngine: (engine: EngineKind) => void;
  hardware: HardwareProfile | null;
  onRefreshHardware: () => void;
  activeModelId: string | null;
  cachedWebLLM: Record<string, boolean>;
  downloadProgress: DownloadProgress | null;
  onCancelDownload: () => void;
  onLoadWebLLM: (modelId: string, label: string) => void;
  onDeleteWebLLM: (modelId: string) => void;
  onUnloadWebLLM: () => void;
  ollamaUrl: string;
  onChangeOllamaUrl: (url: string) => void;
  ollamaModels: OllamaInstalledModel[];
  ollamaConnected: boolean | null;
  ollamaError: string | null;
  ollamaChecking: boolean;
  onCheckOllama: () => void;
  onSelectOllamaModel: (modelName: string) => void;
  onPullOllamaModel: (tag: string) => void;
  onDeleteOllamaModel: (tag: string) => void;
  openaiUrl: string;
  onChangeOpenaiUrl: (url: string) => void;
  openaiModels: string[];
  openaiConnected: boolean | null;
  openaiError: string | null;
  openaiChecking: boolean;
  onCheckOpenai: () => void;
  onSelectOpenaiModel: (modelId: string) => void;
}

export const ModelDrawer: React.FC<ModelDrawerProps> = ({
  open,
  initialSection = 'engine',
  onClose,
  engine,
  onChangeEngine,
  hardware,
  onRefreshHardware,
  activeModelId,
  cachedWebLLM,
  downloadProgress,
  onCancelDownload,
  onLoadWebLLM,
  onDeleteWebLLM,
  onUnloadWebLLM,
  ollamaUrl,
  onChangeOllamaUrl,
  ollamaModels,
  ollamaConnected,
  ollamaError,
  ollamaChecking,
  onCheckOllama,
  onSelectOllamaModel,
  onPullOllamaModel,
  onDeleteOllamaModel,
  openaiUrl,
  onChangeOpenaiUrl,
  openaiModels,
  openaiConnected,
  openaiError,
  openaiChecking,
  onCheckOpenai,
  onSelectOpenaiModel,
}) => {
  const [familyFilter, setFamilyFilter] = useState<
    'All' | 'Vision' | 'IBM' | 'Qwen' | 'Math' | 'Translate' | 'Coding' | 'Reasoning'
  >('All');
  const [customOllamaTag, setCustomOllamaTag] = useState('');
  const [copiedCors, setCopiedCors] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(initialSection === 'setup');

  useEffect(() => {
    if (open) {
      setShowSetup(initialSection === 'setup');
    }
  }, [open, initialSection]);

  const recommendation = useMemo(
    () => (hardware ? getRecommendedModels(hardware) : null),
    [hardware],
  );

  const filteredWebLLM = useMemo(() => {
    return WEBLLM_CATALOG.filter((m) => {
      if (familyFilter === 'All') return true;
      if (familyFilter === 'Vision' || familyFilter === 'IBM') return false;
      if (familyFilter === 'Qwen') return m.family === 'Qwen' || m.name.toLowerCase().includes('qwen');
      if (familyFilter === 'Math') return Boolean(m.math);
      if (familyFilter === 'Translate') return Boolean(m.multilingual);
      if (familyFilter === 'Coding') return Boolean(m.coding);
      if (familyFilter === 'Reasoning') return Boolean(m.reasoning);
      return true;
    });
  }, [familyFilter]);

  const filteredOllamaCatalog = useMemo(() => {
    return OLLAMA_CATALOG.filter((m) => {
      if (familyFilter === 'All') return true;
      if (familyFilter === 'Vision') return Boolean(m.vision);
      if (familyFilter === 'IBM') return m.family === 'IBM';
      if (familyFilter === 'Qwen') return m.family === 'Qwen';
      if (familyFilter === 'Math') return Boolean(m.math);
      if (familyFilter === 'Translate') return Boolean(m.multilingual);
      if (familyFilter === 'Coding') return Boolean(m.coding);
      if (familyFilter === 'Reasoning') return Boolean(m.reasoning);
      return true;
    });
  }, [familyFilter]);

  if (!open) return null;

  const origin = getSafePageOrigin();
  const corsUnix = `OLLAMA_ORIGINS="${origin},http://localhost:3000" ollama serve`;
  const corsWin = `$env:OLLAMA_ORIGINS="${origin},http://localhost:3000"; ollama serve`;
  const ollamaUrlCheck = validateLocalEndpointUrl(ollamaUrl);
  const openaiUrlCheck = validateLocalEndpointUrl(openaiUrl);

  const copySnippet = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCors(id);
    setTimeout(() => setCopiedCors(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Models and Device Specs"
        className="glass-layer-3 flex h-full w-full max-w-xl flex-col overflow-hidden rounded-l-3xl text-[var(--md-on-surface)]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--md-border-subtle)] px-5">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h2 className="type-title text-[var(--md-on-surface)]">
              Models
            </h2>
            <span className="type-meta hidden truncate text-[var(--md-on-surface-var)] sm:inline">
              Local &amp; offline
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close models drawer"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="md-scroll flex-1 space-y-5 overflow-y-auto p-5">
          {/* Active Download Progress Block */}
          {downloadProgress?.active && (
            <section className="rounded-3xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] p-4 text-[var(--md-on-primary-container)]">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    Downloading {downloadProgress.label}
                  </div>
                  <div className="font-md-mono mt-0.5 truncate text-[11px] opacity-80">
                    {downloadProgress.detail}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-md-mono rounded-full border border-[var(--accent-border)] bg-[var(--md-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                    {Math.round(downloadProgress.progress * 100)}%
                  </span>
                  {downloadProgress.engine === 'ollama' && (
                    <button
                      type="button"
                      onClick={onCancelDownload}
                      className="apple-pill-btn flex items-center gap-1 rounded-full border border-[var(--md-error)]/40 bg-[var(--md-surface)] px-3 py-1 text-xs font-medium text-[var(--md-error)]"
                    >
                      <Square className="h-3 w-3" />
                      Stop
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3">
                <PixelWhalePlayground
                  progress={downloadProgress.progress}
                  height="sm"
                />
              </div>
            </section>
          )}

          {/* Device Hardware Specs Surface */}
          <section className="m3-tonal-card rounded-3xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
                <Cpu className="h-4 w-4 text-[var(--md-primary)]" aria-hidden="true" />
                <span>Device specs</span>
              </div>
              <button
                type="button"
                onClick={onRefreshHardware}
                className="apple-pill-btn apple-pill-active flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 py-1 text-xs font-medium text-[var(--md-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Rescan
              </button>
            </div>

            {hardware ? (
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Device tier</div>
                    <div className="font-md-mono truncate font-semibold text-[var(--md-on-surface)]">{hardware.tierLabel}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">WebGPU</div>
                    <div className="font-md-mono truncate font-semibold text-[var(--md-on-surface)]">
                      {hardware.webGpuSupported
                        ? hardware.shaderF16
                          ? 'Ready (FP16)'
                          : 'Ready (FP32)'
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">CPU threads</div>
                    <div className="font-md-mono font-semibold text-[var(--md-on-surface)] tabular-nums">
                      {hardware.hardwareConcurrency ?? 'Unknown'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Memory est.</div>
                    <div className="font-md-mono font-semibold text-[var(--md-on-surface)] tabular-nums">
                      {hardware.deviceMemoryGB !== null ? `${hardware.deviceMemoryGB} GB+` : 'N/A'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Storage</div>
                    <div className="font-md-mono font-semibold text-[var(--md-on-surface)] tabular-nums">
                      {hardware.storageFreeGB !== null ? `${hardware.storageFreeGB} GB free` : 'Unknown'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">VRAM budget</div>
                    <div className="font-md-mono font-semibold text-[var(--md-on-surface)] tabular-nums">
                      ~{(hardware.estimatedVramBudgetMB / 1024).toFixed(1)} GB
                    </div>
                  </div>
                </div>
                {(hardware.adapterDescription || hardware.adapterVendor) && (
                  <div className="font-md-mono px-0.5 text-[11px] text-[var(--md-on-surface-var)]">
                    GPU: {[hardware.adapterVendor, hardware.adapterArchitecture, hardware.adapterDescription].filter(Boolean).join(' · ')}
                  </div>
                )}
                <p className="px-0.5 text-[var(--md-on-surface-var)]">{hardware.tierSummary}</p>
                {recommendation && (
                  <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3.5 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-on-surface)]">
                      Recommended for your device
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--md-on-surface-var)]">
                      {recommendation.summary}
                      {recommendation.lowSpecTip ? ` ${recommendation.lowSpecTip}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { role: 'Images', tag: recommendation.visionTag },
                          { role: 'Proofs', tag: recommendation.geometryTag },
                          { role: 'Chat', tag: recommendation.chatTag },
                        ] as const
                      ).map((rec) => {
                        const installed = ollamaModels.some(
                          (m) => m.name === rec.tag || m.name === `${rec.tag}:latest`,
                        );
                        return (
                          <button
                            key={rec.role}
                            type="button"
                            onClick={() => {
                              if (installed) {
                                setShowSetup(false);
                                onSelectOllamaModel(rec.tag);
                              } else if (ollamaConnected) {
                                setShowSetup(false);
                                onChangeEngine('ollama');
                                onPullOllamaModel(rec.tag);
                              } else {
                                setShowSetup(true);
                              }
                            }}
                            className="m3-nav-active apple-pill-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px]"
                          >
                            <span className="font-semibold">{rec.role}:</span>
                            <span className="font-md-mono">{rec.tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {hardware.webGpuError && (
                  <p className="px-0.5 text-[var(--md-warning)]">{hardware.webGpuError}</p>
                )}
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-3 text-xs text-[var(--md-on-surface-var)]">
                <span className="animate-whale-bob inline-flex shrink-0">
                  <PixelWhale size={64} interactive showSpout={false} />
                </span>
                <p>Inspecting WebGPU, memory, and storage...</p>
              </div>
            )}
          </section>

          {/* Engine Segmented Control */}
          <section>
            <div className="apple-glass-subtle grid grid-cols-4 gap-1 rounded-full p-1">
              {(
                [
                  { id: 'webllm', label: 'WebGPU' },
                  { id: 'ollama', label: 'Ollama' },
                  { id: 'openai-local', label: 'Server' },
                ] as const
              ).map((tab) => {
                const active = !showSetup && engine === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setShowSetup(false);
                      onChangeEngine(tab.id);
                    }}
                    className={`apple-pill-btn whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium ${
                      active
                        ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                        : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowSetup(true)}
                className={`apple-pill-btn whitespace-nowrap rounded-full px-2 py-2 text-xs font-medium ${
                  showSetup
                    ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                    : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                Setup
              </button>
            </div>
          </section>

          {/* ---------------- Offline & Local Setup ---------------- */}
          {showSetup && (
            <OfflineSetupPanel
              ollamaConnected={ollamaConnected}
              hasDeepSeekR1={ollamaModels.some((m) =>
                m.name.toLowerCase().includes('deepseek-r1:1.5b'),
              )}
              hasGraniteVision={ollamaModels.some((m) =>
                m.name.toLowerCase().includes('granite3.2-vision') ||
                m.name.toLowerCase().includes('granite3.3-vision'),
              )}
              recommendedVisionTag={recommendation?.visionTag ?? 'granite3.2-vision:2b'}
              cachedWebLLMCount={Object.values(cachedWebLLM).filter(Boolean).length}
              onCheckOllama={() => {
                onCheckOllama();
                setShowSetup(false);
                onChangeEngine('ollama');
              }}
            />
          )}

          {/* ---------------- Engine A: Browser WebGPU ---------------- */}
          {!showSetup && engine === 'webllm' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--md-on-surface-var)]">
                <p className="px-0.5">
                  Cached in your browser so you can chat offline anytime.
                </p>
                {activeModelId && (
                  <button
                    type="button"
                    onClick={onUnloadWebLLM}
                    className="apple-glass-subtle apple-pill-btn whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--md-on-surface)]"
                  >
                    Unload
                  </button>
                )}
              </div>

              {/* Filter Bar */}
              <div className="md-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['All', 'Qwen', 'Math', 'Translate', 'Coding', 'Reasoning'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFamilyFilter(f)}
                    className={`apple-pill-btn whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                      familyFilter === f
                        ? 'm3-nav-active font-semibold'
                        : 'apple-glass-subtle m3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredWebLLM.map((entry) => {
                  const shaderF16 = hardware?.shaderF16 ?? true;
                  const resolvedId = resolveWebLLMModelId(entry, shaderF16);
                  const vramMB = resolveWebLLMVramMB(entry, shaderF16);
                  const isCached = Boolean(cachedWebLLM[resolvedId]);
                  const isActive = activeModelId === resolvedId;
                  const fit = hardware ? rateWebLLMModelFit(vramMB, hardware) : 'compatible';
                  const isBusy = Boolean(downloadProgress?.active);

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-3xl p-4 transition-colors ${
                        isActive
                          ? 'm3-nav-active'
                          : 'm3-tonal-card'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-md-display text-sm font-semibold text-[var(--md-on-surface)]">
                              {entry.name}
                            </span>
                            {isActive && (
                              <span className="rounded-full bg-[var(--md-primary)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-primary)]">
                                Loaded
                              </span>
                            )}
                            {!isActive && isCached && (
                              <span className="rounded-full border border-[var(--md-success)]/40 bg-[var(--md-success-container)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-success-container)]">
                                Offline
                              </span>
                            )}
                          </div>
                          <div className="font-md-mono mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                            <span>
                              {entry.params} · ~{entry.downloadMB >= 1000 ? `${(entry.downloadMB / 1024).toFixed(1)} GB` : `${entry.downloadMB} MB`} · {(vramMB / 1024).toFixed(1)} GB VRAM
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 font-sans text-[10.5px] font-medium ${
                                fit === 'recommended'
                                  ? 'border-[var(--md-success)]/40 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
                                  : fit === 'too-large'
                                    ? 'border-[var(--md-error)]/40 bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
                                    : fit === 'heavy'
                                      ? 'border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)]'
                                      : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] text-[var(--md-on-surface-var)]'
                              }`}
                            >
                              {formatFitLabel(fit)}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                            {entry.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || isActive || hardware?.webGpuSupported === false}
                            onClick={() => onLoadWebLLM(resolvedId, entry.name)}
                            className={`apple-pill-btn flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45 ${
                              isActive
                                ? 'apple-pill-active text-[var(--md-primary)]'
                                : 'apple-pill-primary'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Active
                              </>
                            ) : isCached ? (
                              <>
                                <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                                Load
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Download
                              </>
                            )}
                          </button>

                          {isCached && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onDeleteWebLLM(resolvedId)}
                              className="apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs text-[var(--md-on-surface-var)] hover:text-[var(--md-error)] disabled:opacity-45"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ---------------- Engine B: Ollama Local Daemon ---------------- */}
          {!showSetup && engine === 'ollama' && (
            <section className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="ollama-url" className="block px-0.5 text-xs font-medium text-[var(--md-on-surface-var)]">
                  Endpoint URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="ollama-url"
                    type="url"
                    value={ollamaUrl}
                    onChange={(e) => onChangeOllamaUrl(e.target.value)}
                    placeholder="http://127.0.0.1:11434"
                    className="apple-glass-subtle font-md-mono min-w-0 flex-1 rounded-full px-4 py-2 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={ollamaChecking || !ollamaUrlCheck.ok}
                    onClick={onCheckOllama}
                    className="apple-pill-btn apple-pill-primary flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    <Server className="h-3.5 w-3.5" aria-hidden="true" />
                    {ollamaChecking ? 'Checking...' : 'Connect'}
                  </button>
                </div>
                {!ollamaUrlCheck.ok && (
                  <p className="rounded-2xl border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-3.5 py-2 text-xs font-medium text-[var(--md-on-error-container)]">
                    {ollamaUrlCheck.error}
                  </p>
                )}
                {ollamaUrlCheck.ok && !ollamaUrlCheck.isLocalHost && (
                  <p className="rounded-2xl border border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] px-3.5 py-2 text-xs text-[var(--md-on-warning-container)]">
                    This address is outside your computer. Only connect if you trust it—chats and attachments will be sent there.
                  </p>
                )}
                {ollamaConnected === true && (
                  <p className="font-md-mono inline-flex rounded-full border border-[var(--md-success)]/40 bg-[var(--md-success-container)] px-3 py-1 text-xs font-medium text-[var(--md-on-success-container)]">
                    Connected · {ollamaModels.length} {ollamaModels.length === 1 ? 'model' : 'models'}
                  </p>
                )}
                {ollamaError && (
                  <div className="space-y-2.5 rounded-2xl border border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] p-4 text-xs text-[var(--md-on-warning-container)]">
                    <p className="font-medium">{ollamaError}</p>
                    <p className="opacity-85">
                      Allow browser access to your server:
                    </p>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface)] px-3.5 py-2">
                        <code className="font-md-mono min-w-0 truncate text-[11px] text-[var(--md-on-surface)]">
                          {corsUnix}
                        </code>
                        <button
                          type="button"
                          onClick={() => copySnippet('unix', corsUnix)}
                          className="shrink-0 text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
                          aria-label="Copy macOS/Linux command"
                        >
                          {copiedCors === 'unix' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface)] px-3.5 py-2">
                        <code className="font-md-mono min-w-0 truncate text-[11px] text-[var(--md-on-surface)]">
                          {corsWin}
                        </code>
                        <button
                          type="button"
                          onClick={() => copySnippet('win', corsWin)}
                          className="shrink-0 text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
                          aria-label="Copy Windows PowerShell command"
                        >
                          {copiedCors === 'win' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {ollamaModels.length > 0 && (
                <div className="space-y-2">
                  <div className="px-0.5 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
                    Installed on this machine
                  </div>
                  <div className="space-y-2">
                    {ollamaModels.map((m) => {
                      const isActive = activeModelId === m.name;
                      return (
                        <div
                          key={m.name}
                          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5 ${
                            isActive
                              ? 'm3-nav-active'
                              : 'm3-tonal-card'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-md-mono truncate text-sm font-medium text-[var(--md-on-surface)]">
                              {m.name}
                            </div>
                            <div className="font-md-mono mt-0.5 text-xs text-[var(--md-on-surface-var)] tabular-nums">
                              {formatBytes(m.size)}
                              {m.details?.parameter_size ? ` · ${m.details.parameter_size}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onSelectOllamaModel(m.name)}
                              className={`apple-pill-btn whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
                                isActive
                                  ? 'apple-pill-active text-[var(--md-primary)]'
                                  : 'apple-pill-primary'
                              }`}
                            >
                              {isActive ? 'Active' : 'Use'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteOllamaModel(m.name)}
                              aria-label={`Remove ${m.name}`}
                              className="apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor="ollama-pull-tag" className="block px-0.5 text-xs font-semibold text-[var(--md-on-surface)]">
                  Download a model tag
                </label>
                <div className="flex gap-2">
                  <input
                    id="ollama-pull-tag"
                    type="text"
                    value={customOllamaTag}
                    onChange={(e) => setCustomOllamaTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customOllamaTag.trim()) {
                        onPullOllamaModel(customOllamaTag.trim());
                        setCustomOllamaTag('');
                      }
                    }}
                    placeholder="e.g. qwen2.5-math:7b or qwen3:4b"
                    className="apple-glass-subtle font-md-mono min-w-0 flex-1 rounded-full px-4 py-2 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!customOllamaTag.trim() || Boolean(downloadProgress?.active)}
                    onClick={() => {
                      onPullOllamaModel(customOllamaTag.trim());
                      setCustomOllamaTag('');
                    }}
                    className="m3-nav-active apple-pill-btn flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Pull
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="md-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['All', 'Vision', 'IBM', 'Math', 'Qwen', 'Translate', 'Coding', 'Reasoning'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFamilyFilter(f)}
                      className={`apple-pill-btn whitespace-nowrap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                        familyFilter === f
                          ? 'm3-nav-active font-semibold'
                          : 'apple-glass-subtle m3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="space-y-2.5">
                  {filteredOllamaCatalog.map((item) => {
                    const installed = ollamaModels.some(
                      (m) => m.name === item.tag || m.name === `${item.tag}:latest`,
                    );
                    const fit = hardware ? rateOllamaModelFit(item.minRamGB, hardware) : 'compatible';
                    return (
                      <div
                        key={item.tag}
                        className="m3-tonal-card flex items-start justify-between gap-3 rounded-3xl p-4"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-md-display text-sm font-semibold text-[var(--md-on-surface)]">
                              {item.name}
                            </span>
                            {item.vision && (
                              <span className="m3-nav-active rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                                Reads images
                              </span>
                            )}
                          </div>
                          <div className="font-md-mono mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                            <span>{item.tag} · {item.diskGB} GB · {item.minRamGB} GB+ RAM</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 font-sans text-[10.5px] font-medium ${
                                fit === 'recommended'
                                  ? 'border-[var(--md-success)]/40 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
                                  : fit === 'too-large'
                                    ? 'border-[var(--md-error)]/40 bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
                                    : fit === 'heavy'
                                      ? 'border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] text-[var(--md-on-warning-container)]'
                                      : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] text-[var(--md-on-surface-var)]'
                              }`}
                            >
                              {formatFitLabel(fit)}
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-[var(--md-on-surface-var)]">{item.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(downloadProgress?.active) && !installed}
                          onClick={() =>
                            installed ? onSelectOllamaModel(item.tag) : onPullOllamaModel(item.tag)
                          }
                          className="apple-pill-btn apple-pill-primary shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-medium disabled:opacity-45"
                        >
                          {installed ? 'Use' : 'Pull'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* ---------------- Engine C: OpenAI-Compatible Local Server ---------------- */}
          {!showSetup && engine === 'openai-local' && (
            <section className="space-y-4">
              <p className="px-0.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                Connect to LM Studio, llama.cpp server, Jan, or vLLM.
              </p>
              <div className="space-y-2">
                <label htmlFor="openai-url" className="block px-0.5 text-xs font-medium text-[var(--md-on-surface-var)]">
                  Server base URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="openai-url"
                    type="url"
                    value={openaiUrl}
                    onChange={(e) => onChangeOpenaiUrl(e.target.value)}
                    placeholder="http://127.0.0.1:1234/v1"
                    className="apple-glass-subtle font-md-mono min-w-0 flex-1 rounded-full px-4 py-2 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={openaiChecking || !openaiUrlCheck.ok}
                    onClick={onCheckOpenai}
                    className="apple-pill-btn apple-pill-primary flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    <Server className="h-3.5 w-3.5" aria-hidden="true" />
                    {openaiChecking ? 'Checking...' : 'Detect'}
                  </button>
                </div>
                {!openaiUrlCheck.ok && (
                  <p className="rounded-2xl border border-[var(--md-error)]/40 bg-[var(--md-error-container)] px-3.5 py-2 text-xs font-medium text-[var(--md-on-error-container)]">
                    {openaiUrlCheck.error}
                  </p>
                )}
                {openaiUrlCheck.ok && !openaiUrlCheck.isLocalHost && (
                  <p className="rounded-2xl border border-[var(--md-warning)]/40 bg-[var(--md-warning-container)] px-3.5 py-2 text-xs text-[var(--md-on-warning-container)]">
                    This address is outside your computer. Only connect if you trust it—chats and attachments will be sent there.
                  </p>
                )}
                {openaiConnected === true && (
                  <p className="font-md-mono inline-flex rounded-full border border-[var(--md-success)]/40 bg-[var(--md-success-container)] px-3 py-1 text-xs font-medium text-[var(--md-on-success-container)]">
                    Connected · {openaiModels.length} {openaiModels.length === 1 ? 'model' : 'models'}
                  </p>
                )}
                {openaiError && <p className="px-0.5 text-xs text-[var(--md-warning)]">{openaiError}</p>}
              </div>

              {openaiModels.length > 0 && (
                <div className="space-y-2">
                  {openaiModels.map((id) => {
                    const isActive = activeModelId === id;
                    return (
                      <div
                        key={id}
                        className="m3-tonal-card flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5"
                      >
                        <span className="font-md-mono truncate text-sm font-medium text-[var(--md-on-surface)]">{id}</span>
                        <button
                          type="button"
                          onClick={() => onSelectOpenaiModel(id)}
                          className={`apple-pill-btn shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium ${
                            isActive
                              ? 'apple-pill-active text-[var(--md-primary)]'
                              : 'apple-pill-primary'
                          }`}
                        >
                          {isActive ? 'Active' : 'Use'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};
