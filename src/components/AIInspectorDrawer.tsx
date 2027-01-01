import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  Copy,
  Cpu,
  Network,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ChatMessage,
  DownloadProgress,
  EngineKind,
  HardwareProfile,
  OllamaInstalledModel,
  WorkspaceMode,
} from '../types/terminal';
import { formatFitLabel, rateWebLLMModelFit } from '../lib/hardware';
import { WEBLLM_CATALOG, resolveWebLLMModelId, resolveWebLLMVramMB } from '../lib/modelCatalog';
import { PixelWhale } from './PixelWhale';

export type InspectorTab = 'thinking' | 'monitor' | 'map';

interface AIInspectorDrawerProps {
  open: boolean;
  tab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  onClose: () => void;
  showThinking: boolean;
  onToggleShowThinking: () => void;
  messages: ChatMessage[];
  isGenerating: boolean;
  downloadProgress: DownloadProgress | null;
  engine: EngineKind;
  activeModelId: string | null;
  hardware: HardwareProfile | null;
  onRefreshHardware: () => void;
  cachedWebLLM: Record<string, boolean>;
  ollamaModels: OllamaInstalledModel[];
  onSwitchMode: (mode: WorkspaceMode) => void;
  onOpenModels: () => void;
  onLoadWebLLM: (modelId: string, label: string) => void;
  isOnline?: boolean;
  clockText?: string;
}

interface ThinkingTrace {
  msgId: string;
  model: string;
  content: string;
  closed: boolean;
  timestamp: number;
  approxTokens: number;
}

function extractThinkingTraces(messages: ChatMessage[]): ThinkingTrace[] {
  const traces: ThinkingTrace[] = [];
  for (const m of messages) {
    if (m.role !== 'assistant' || !m.content) continue;
    let cursor = 0;
    while (cursor < m.content.length) {
      const start = m.content.indexOf('<think>', cursor);
      if (start === -1) break;
      const end = m.content.indexOf('</think>', start + 7);
      const closed = end !== -1;
      const body = (closed ? m.content.slice(start + 7, end) : m.content.slice(start + 7)).trim();
      if (body) {
        traces.push({
          msgId: m.id,
          model: m.model || 'Assistant',
          content: body,
          closed,
          timestamp: m.timestamp,
          approxTokens: Math.max(1, Math.round(body.length / 4)),
        });
      }
      if (!closed) break;
      cursor = end + 8;
    }
  }
  return traces.reverse();
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

interface MapNode {
  id: string;
  label: string;
  sub: string;
  col: 0 | 1 | 2;
  y: number;
}

interface MapEdge {
  from: string;
  to: string;
}

const MAP_TASKS: MapNode[] = [
  { id: 't-chat', label: 'Chat', sub: 'General Q&A', col: 0, y: 42 },
  { id: 't-math', label: 'Hard Math', sub: 'Algebra & calculus', col: 0, y: 102 },
  { id: 't-geo', label: 'Geometry', sub: 'Proofs & plots', col: 0, y: 162 },
  { id: 't-tr', label: 'Translate', sub: '22 languages', col: 0, y: 222 },
  { id: 't-code', label: 'Coding', sub: 'Debug & write', col: 0, y: 282 },
  { id: 't-reason', label: 'Reasoning', sub: 'Step-by-step', col: 0, y: 342 },
];

const MAP_EXPERTS: MapNode[] = [
  { id: 'e-qwen', label: 'Qwen 2.5 / 3', sub: 'General + multilingual', col: 1, y: 42 },
  { id: 'e-math', label: 'Qwen 2.5 Math', sub: 'Symbolic & proofs', col: 1, y: 102 },
  { id: 'e-cas', label: 'CAS Engine', sub: 'mathjs exact engine', col: 1, y: 162 },
  { id: 'e-geo', label: 'Geometry Engine', sub: 'SVG vector plots', col: 1, y: 222 },
  { id: 'e-coder', label: 'Qwen 2.5 Coder', sub: 'Code synthesis', col: 1, y: 282 },
  { id: 'e-r1', label: 'DeepSeek-R1', sub: '<think> reasoning', col: 1, y: 342 },
];

const MAP_RUNTIMES: MapNode[] = [
  { id: 'r-cpu', label: 'Instant CPU', sub: 'Zero download', col: 2, y: 102 },
  { id: 'r-webgpu', label: 'WebGPU', sub: 'In-browser', col: 2, y: 192 },
  { id: 'r-ollama', label: 'Local Server', sub: 'Ollama engine', col: 2, y: 282 },
];

const MAP_EDGES: MapEdge[] = [
  { from: 't-chat', to: 'e-qwen' },
  { from: 't-math', to: 'e-math' },
  { from: 't-math', to: 'e-cas' },
  { from: 't-geo', to: 'e-geo' },
  { from: 't-geo', to: 'e-math' },
  { from: 't-tr', to: 'e-qwen' },
  { from: 't-code', to: 'e-coder' },
  { from: 't-reason', to: 'e-r1' },
  { from: 'e-qwen', to: 'r-webgpu' },
  { from: 'e-qwen', to: 'r-ollama' },
  { from: 'e-math', to: 'r-ollama' },
  { from: 'e-math', to: 'r-webgpu' },
  { from: 'e-cas', to: 'r-cpu' },
  { from: 'e-geo', to: 'r-cpu' },
  { from: 'e-coder', to: 'r-webgpu' },
  { from: 'e-coder', to: 'r-ollama' },
  { from: 'e-r1', to: 'r-webgpu' },
  { from: 'e-r1', to: 'r-ollama' },
];

const COL_X = [10, 178, 356];
const NODE_W = [118, 134, 112];
const NODE_H = 44;

export const AIInspectorDrawer: React.FC<AIInspectorDrawerProps> = ({
  open,
  tab,
  onChangeTab,
  onClose,
  showThinking,
  onToggleShowThinking,
  messages,
  isGenerating,
  downloadProgress,
  engine,
  activeModelId,
  hardware,
  onRefreshHardware,
  cachedWebLLM,
  ollamaModels,
  onSwitchMode,
  onOpenModels,
  onLoadWebLLM,
  isOnline = true,
  clockText,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string>('t-math');
  const [heapInfo, setHeapInfo] = useState<{ usedMB: number; limitMB: number } | null>(null);
  const [liveClock, setLiveClock] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour12: false }),
  );

  const traces = useMemo(() => extractThinkingTraces(messages), [messages]);

  const inferenceRuns = useMemo(() => {
    return messages
      .filter((m) => m.role === 'assistant' && m.tokensPerSec !== undefined)
      .slice(-8)
      .reverse();
  }, [messages]);

  const metrics = useMemo(() => {
    const completed = messages.filter((m) => m.role === 'assistant' && m.tokenCount !== undefined);
    const totalTokens = completed.reduce((acc, m) => acc + (m.tokenCount ?? 0), 0);
    const speeds = completed.map((m) => m.tokensPerSec ?? 0).filter((v) => v > 0);
    const avgSpeed = speeds.length > 0 ? +(speeds.reduce((a, b) => a + b, 0) / speeds.length).toFixed(1) : null;
    const lastSpeed = speeds.length > 0 ? speeds[speeds.length - 1] : null;
    const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 1;
    const userPrompts = messages.filter((m) => m.role === 'user').length;
    return { totalTokens, avgSpeed, lastSpeed, maxSpeed, userPrompts, runsCount: completed.length };
  }, [messages]);

  // Read live JS heap telemetry and clock in Monitor tab only while open
  useEffect(() => {
    if (!open || tab !== 'monitor') return;
    const updateTick = () => {
      setLiveClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
      const mem = (performance as PerformanceWithMemory).memory;
      if (mem && mem.jsHeapSizeLimit > 0) {
        setHeapInfo({
          usedMB: Math.round(mem.usedJSHeapSize / (1024 * 1024)),
          limitMB: Math.round(mem.jsHeapSizeLimit / (1024 * 1024)),
        });
      } else {
        setHeapInfo(null);
      }
    };
    updateTick();
    const id = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(id);
  }, [open, tab]);

  const expertStatuses = useMemo(() => {
    const shaderF16 = hardware?.shaderF16 ?? true;
    const checkMatch = (predicate: (name: string) => boolean) => {
      const activeHit = Boolean(activeModelId && predicate(activeModelId.toLowerCase()));
      if (activeHit) return 'Active';
      const ollamaHit = ollamaModels.some((m) => predicate(m.name.toLowerCase()));
      if (ollamaHit) return 'Installed';
      const webllmCached = Object.entries(cachedWebLLM).some(
        ([id, ok]) => ok && predicate(id.toLowerCase()),
      );
      if (webllmCached) return 'Cached';
      return 'Catalog';
    };

    const pickWebLLM = (fn: (m: (typeof WEBLLM_CATALOG)[number]) => boolean) => {
      const entry = WEBLLM_CATALOG.find(fn);
      if (!entry) return null;
      const resolvedId = resolveWebLLMModelId(entry, shaderF16);
      const vramMB = resolveWebLLMVramMB(entry, shaderF16);
      const fit = hardware ? rateWebLLMModelFit(vramMB, hardware) : 'compatible';
      return { entry, resolvedId, vramMB, fit };
    };

    return {
      'e-qwen': {
        status: checkMatch((n) => n.includes('qwen') && !n.includes('math') && !n.includes('coder')),
        detail: 'Primary multilingual chat and translation model family.',
        candidate: pickWebLLM((m) => m.family === 'Qwen' && !m.coding && !m.math),
        mode: 'chat' as WorkspaceMode,
      },
      'e-math': {
        status: checkMatch((n) => n.includes('math') || n.includes('qwen3')),
        detail: 'Specialized math derivation model for proofs and word problems.',
        candidate: pickWebLLM((m) => Boolean(m.math)),
        mode: 'math' as WorkspaceMode,
      },
      'e-cas': {
        status: 'Built-in',
        detail: 'Deterministic offline mathjs engine for derivatives, algebra, matrices, and complex numbers.',
        candidate: null,
        mode: 'math' as WorkspaceMode,
      },
      'e-geo': {
        status: 'Built-in',
        detail: 'Offline computational geometry solver with interactive SVG plots (circumcenter, incenter, tangents).',
        candidate: null,
        mode: 'math' as WorkspaceMode,
      },
      'e-coder': {
        status: checkMatch((n) => n.includes('coder')),
        detail: 'Code generation and debugging specialist.',
        candidate: pickWebLLM((m) => Boolean(m.coding)),
        mode: 'chat' as WorkspaceMode,
      },
      'e-r1': {
        status: checkMatch((n) => n.includes('deepseek') || n.includes('r1')),
        detail: 'Distilled reasoning model that streams explicit <think>...</think> chains.',
        candidate: pickWebLLM((m) => Boolean(m.reasoning)),
        mode: 'chat' as WorkspaceMode,
      },
    } as Record<
      string,
      {
        status: string;
        detail: string;
        candidate: ReturnType<typeof pickWebLLM>;
        mode: WorkspaceMode;
      }
    >;
  }, [activeModelId, cachedWebLLM, hardware, ollamaModels]);

  // Compute connected nodes/edges from selectedNode for interactive highlighting
  const activeSet = useMemo(() => {
    const nodes = new Set<string>([selectedNode]);
    const edges = new Set<string>();
    const pushEdge = (e: MapEdge) => edges.add(`${e.from}->${e.to}`);

    // Walk forward & backward across edges
    for (const e of MAP_EDGES) {
      if (e.from === selectedNode || e.to === selectedNode) {
        nodes.add(e.from);
        nodes.add(e.to);
        pushEdge(e);
      }
    }
    // Second hop so selecting a task illuminates its runtime tier too
    const firstHop = new Set(nodes);
    for (const e of MAP_EDGES) {
      if (firstHop.has(e.from) && selectedNode.startsWith('t-')) {
        nodes.add(e.to);
        pushEdge(e);
      } else if (firstHop.has(e.to) && selectedNode.startsWith('r-')) {
        nodes.add(e.from);
        pushEdge(e);
      }
    }
    return { nodes, edges };
  }, [selectedNode]);

  if (!open) return null;

  const allNodes = [...MAP_TASKS, ...MAP_EXPERTS, ...MAP_RUNTIMES];
  const nodeById = Object.fromEntries(allNodes.map((n) => [n.id, n]));
  const selectedMeta = nodeById[selectedNode];
  const selectedExpertInfo = selectedNode.startsWith('e-') ? expertStatuses[selectedNode] : null;
  const linkedExperts = MAP_EXPERTS.filter((n) => activeSet.nodes.has(n.id));
  const primaryCandidate =
    selectedExpertInfo?.candidate ??
    linkedExperts.map((n) => expertStatuses[n.id]?.candidate).find(Boolean) ??
    null;

  const engineLabel =
    engine === 'webllm' ? 'WebGPU' : engine === 'ollama' ? 'Local Server' : 'Server';

  const statusText = isGenerating
    ? 'Generating'
    : downloadProgress?.active
      ? 'Downloading'
      : activeModelId
        ? 'Ready'
        : 'Idle';

  const copyTrace = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1400);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="AI Inspector"
        className="glass-layer-3 flex h-full w-full max-w-xl flex-col overflow-hidden rounded-l-3xl text-[var(--md-on-surface)]"
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--md-border-subtle)] px-5">
          <h2 className="type-title text-[var(--md-on-surface)]">
            AI Inspector
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Inspector"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 py-3.5">
          <div className="apple-glass-subtle type-meta grid grid-cols-3 gap-1 rounded-full p-1">
            {(
              [
                { id: 'thinking', label: 'Thinking AI', icon: Brain },
                { id: 'monitor', label: 'Monitor', icon: Activity },
                { id: 'map', label: 'Expert Map', icon: Network },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`apple-pill-btn flex h-8 items-center justify-center gap-2 whitespace-nowrap rounded-full px-2 font-medium ${
                    active
                      ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                      : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="md-scroll flex-1 space-y-4 overflow-y-auto px-5 pb-5">
          {/* ---------------- TAB 1: SHOW THINKING AI ---------------- */}
          {tab === 'thinking' && (
            <section className="space-y-4">
              <div className="m3-tonal-card flex items-center justify-between gap-4 rounded-3xl p-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                    Show thinking in chat
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                    Auto-expand <code className="font-md-mono">&lt;think&gt;</code> blocks and ask models for step-by-step reasoning before answering.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showThinking}
                  onClick={onToggleShowThinking}
                  className={`apple-pill-btn relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    showThinking
                      ? 'bg-[var(--md-primary)]'
                      : 'bg-[var(--md-surface-highest)]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
                      showThinking
                        ? 'translate-x-4 bg-[var(--md-on-primary)]'
                        : 'translate-x-0 bg-[var(--md-on-surface-var)]'
                    }`}
                  />
                </button>
              </div>

              {isGenerating && (
                <div className="font-md-mono rounded-2xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] px-4 py-2.5 text-xs font-medium text-[var(--md-on-primary-container)] flex items-center gap-2.5">
                  <span className="animate-whale-bob inline-flex shrink-0">
                    <PixelWhale size={52} showSpout={false} />
                  </span>
                  <span>Streaming live output from {activeModelId || engineLabel}...</span>
                </div>
              )}

              {traces.length === 0 ? (
                <div className="m3-tonal-card rounded-3xl p-6 text-center space-y-2">
                  <Brain className="mx-auto h-6 w-6 text-[var(--md-primary)] opacity-80" aria-hidden="true" />
                  <div className="text-sm font-semibold text-[var(--md-on-surface)]">
                    No reasoning traces yet
                  </div>
                  <p className="mx-auto max-w-xs text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                    Enable the switch above or load a reasoning model like DeepSeek-R1 or Qwen 3 to inspect real thought chains here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {traces.map((trace, idx) => (
                    <div
                      key={`${trace.msgId}-${idx}`}
                      className="m3-tonal-card rounded-3xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="apple-pill-active font-md-mono truncate max-w-[180px] rounded-full px-2.5 py-0.5 font-semibold text-[var(--md-on-surface)]">
                            {trace.model}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                              trace.closed
                                ? 'border-[var(--md-success)]/40 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
                                : 'border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                            }`}
                          >
                            {trace.closed ? 'Complete' : 'Live'}
                          </span>
                          <span className="font-md-mono text-[10px] text-[var(--md-on-surface-var)] tabular-nums">
                            ~{trace.approxTokens} tok
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyTrace(`${trace.msgId}-${idx}`, trace.content)}
                          className="apple-pill-active apple-pill-btn flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
                        >
                          {copiedId === `${trace.msgId}-${idx}` ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedId === `${trace.msgId}-${idx}` ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="md-scroll font-md-mono max-h-60 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                        {trace.content}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ---------------- TAB 2: LIVE MONITOR ---------------- */}
          {tab === 'monitor' && (
            <section className="space-y-4">
              {/* Live KPI Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="m3-tonal-card rounded-2xl p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-var)]">
                    Status
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-base font-semibold text-[var(--md-on-surface)]">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        isGenerating
                          ? 'animate-pulse bg-[var(--md-primary)]'
                          : activeModelId
                            ? 'bg-[var(--md-success)]'
                            : 'bg-[var(--md-outline)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{statusText}</span>
                  </div>
                  <div className="font-md-mono mt-0.5 truncate text-[11px] text-[var(--md-on-surface-var)]">
                    {activeModelId ?? engineLabel}
                  </div>
                </div>

                <div className="m3-tonal-card rounded-2xl p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-var)]">
                    Last Speed
                  </div>
                  <div className="font-md-mono mt-1 text-base font-semibold tabular-nums text-[var(--md-on-surface)]">
                    {metrics.lastSpeed !== null ? `${metrics.lastSpeed} tok/s` : '—'}
                  </div>
                  <div className="font-md-mono mt-0.5 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                    Avg: {metrics.avgSpeed !== null ? `${metrics.avgSpeed} tok/s` : '—'}
                  </div>
                </div>

                <div className="m3-tonal-card rounded-2xl p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-var)]">
                    Session Tokens
                  </div>
                  <div className="font-md-mono mt-1 text-base font-semibold tabular-nums text-[var(--md-on-surface)]">
                    {metrics.totalTokens.toLocaleString()}
                  </div>
                  <div className="font-md-mono mt-0.5 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                    {metrics.runsCount} {metrics.runsCount === 1 ? 'run' : 'runs'} · {metrics.userPrompts} prompts
                  </div>
                </div>

                <div className="m3-tonal-card rounded-2xl p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-on-surface-var)]">
                    JS Heap
                  </div>
                  <div className="font-md-mono mt-1 text-base font-semibold tabular-nums text-[var(--md-on-surface)]">
                    {heapInfo ? `${heapInfo.usedMB} MB` : 'N/A'}
                  </div>
                  <div className="font-md-mono mt-0.5 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                    {heapInfo ? `of ${heapInfo.limitMB} MB limit` : 'Browser does not expose'}
                  </div>
                </div>
              </div>

              {/* Throughput Bars */}
              <div className="m3-tonal-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
                    Recent inference runs
                  </span>
                  <span className="font-md-mono text-[var(--md-on-surface-var)]">tok/s</span>
                </div>
                {inferenceRuns.length === 0 ? (
                  <p className="py-2 text-xs text-[var(--md-on-surface-var)]">
                    Send a prompt to record real token speed and latency per run.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {inferenceRuns.map((run) => {
                      const pct = Math.max(8, Math.round(((run.tokensPerSec ?? 0) / metrics.maxSpeed) * 100));
                      return (
                        <div key={run.id} className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-md-mono truncate font-medium text-[var(--md-on-surface)]">
                              {run.model || 'Assistant'}
                            </span>
                            <span className="font-md-mono shrink-0 text-[var(--md-on-surface-var)] tabular-nums">
                              {run.tokenCount ?? 0} tok ·{' '}
                              {run.durationMs ? `${(run.durationMs / 1000).toFixed(1)}s` : '—'} ·{' '}
                              <strong className="text-[var(--md-on-surface)]">{run.tokensPerSec} tok/s</strong>
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--md-surface-low)]">
                            <div
                              className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Hardware Specs Snapshot */}
              <div className="m3-tonal-card rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
                    <Cpu className="h-4 w-4 text-[var(--md-primary)]" aria-hidden="true" />
                    <span>Hardware telemetry</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRefreshHardware}
                    className="apple-pill-active apple-pill-btn flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--md-primary)]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Rescan
                  </button>
                </div>

                {hardware ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">WebGPU</div>
                      <div className="font-md-mono font-semibold text-[var(--md-on-surface)]">
                        {hardware.webGpuSupported
                          ? hardware.shaderF16
                            ? 'Ready (FP16)'
                            : 'Ready (FP32)'
                          : 'Unavailable'}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Tier</div>
                      <div className="font-md-mono font-semibold text-[var(--md-on-surface)]">
                        {hardware.tierLabel}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">CPU / RAM</div>
                      <div className="font-md-mono font-semibold tabular-nums text-[var(--md-on-surface)]">
                        {hardware.hardwareConcurrency ?? '?'}t ·{' '}
                        {hardware.deviceMemoryGB !== null ? `${hardware.deviceMemoryGB} GB+` : 'N/A'}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Storage / VRAM</div>
                      <div className="font-md-mono font-semibold tabular-nums text-[var(--md-on-surface)]">
                        {hardware.storageFreeGB !== null ? `${hardware.storageFreeGB} GB` : '?'} · ~
                        {(hardware.estimatedVramBudgetMB / 1024).toFixed(1)} GB
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--md-on-surface-var)]">Scanning device...</p>
                )}
              </div>

              {/* Activity Log */}
              <div className="m3-tonal-card rounded-3xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
                    Activity log
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      isOnline
                        ? 'border-[var(--md-success)]/40 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
                        : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] text-[var(--md-on-surface-var)]'
                    }`}
                  >
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div className="space-y-1.5 font-md-mono text-[11px] leading-snug text-[var(--md-on-surface-var)]">
                  <div className="flex items-start gap-2">
                    <span className="shrink-0 text-[var(--md-primary)] tabular-nums">
                      {clockText || liveClock}
                    </span>
                    <span className="min-w-0 break-words">
                      Session initialized ({hardware?.tierLabel ?? 'local host'} ·{' '}
                      {Object.values(cachedWebLLM).filter(Boolean).length} cached web models)
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="shrink-0 text-[var(--md-primary)] tabular-nums">
                      {clockText || liveClock}
                    </span>
                    <span className="min-w-0 break-words">
                      {activeModelId
                        ? `Active model ${activeModelId} attached on ${engine} runtime.`
                        : 'No active model loaded — open Models in the sidebar to select or download one.'}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ---------------- TAB 3: EXPERT MAP ---------------- */}
          {tab === 'map' && (
            <section className="space-y-4">
              <p className="px-0.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
                Click any task, expert model, or engine node to inspect its routing path.
              </p>

              {/* Interactive SVG Routing Map */}
              <div className="m3-tonal-card md-scroll overflow-x-auto rounded-3xl p-3">
                <svg
                  viewBox="0 0 478 398"
                  className="mx-auto block w-full min-w-[420px] select-none"
                  role="img"
                  aria-label="Interactive expert routing map linking tasks to models and engines"
                >
                  {/* Column headers */}
                  <text
                    x={COL_X[0] + NODE_W[0] / 2}
                    y={16}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="var(--md-on-surface-var)"
                  >
                    TASK DOMAIN
                  </text>
                  <text
                    x={COL_X[1] + NODE_W[1] / 2}
                    y={16}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="var(--md-on-surface-var)"
                  >
                    EXPERT / ENGINE
                  </text>
                  <text
                    x={COL_X[2] + NODE_W[2] / 2}
                    y={16}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="var(--md-on-surface-var)"
                  >
                    ENGINE
                  </text>

                  {/* Curved Bezier routing lines */}
                  {MAP_EDGES.map((edge) => {
                    const a = nodeById[edge.from];
                    const b = nodeById[edge.to];
                    const x1 = COL_X[a.col] + NODE_W[a.col];
                    const y1 = a.y + NODE_H / 2;
                    const x2 = COL_X[b.col];
                    const y2 = b.y + NODE_H / 2;
                    const cx = (x1 + x2) / 2;
                    const isLit = activeSet.edges.has(`${edge.from}->${edge.to}`);
                    return (
                      <path
                        key={`${edge.from}-${edge.to}`}
                        d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={isLit ? 'var(--md-primary)' : 'var(--md-outline-var)'}
                        strokeWidth={isLit ? 2.2 : 1.15}
                        strokeOpacity={isLit ? 0.95 : 0.45}
                      />
                    );
                  })}

                  {/* Nodes */}
                  {allNodes.map((node) => {
                    const x = COL_X[node.col];
                    const w = NODE_W[node.col];
                    const isSelected = node.id === selectedNode;
                    const isLit = activeSet.nodes.has(node.id);
                    const expertInfo = node.col === 1 ? expertStatuses[node.id] : null;
                    const dotColor =
                      expertInfo?.status === 'Active' || expertInfo?.status === 'Built-in'
                        ? 'var(--md-success)'
                        : expertInfo?.status === 'Cached' || expertInfo?.status === 'Installed'
                          ? 'var(--md-primary)'
                          : 'var(--md-outline-var)';

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${x}, ${node.y})`}
                        onClick={() => setSelectedNode(node.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          width={w}
                          height={NODE_H}
                          rx={12}
                          fill={
                            isSelected
                              ? 'var(--md-primary)'
                              : isLit
                                ? 'var(--md-primary-container)'
                                : 'var(--md-surface)'
                          }
                          stroke={
                            isSelected || isLit ? 'var(--md-primary)' : 'var(--md-outline-var)'
                          }
                          strokeWidth={isSelected ? 1.5 : 1}
                          fillOpacity={isSelected ? 1 : isLit ? 0.92 : 0.95}
                        />
                        {expertInfo && (
                          <circle
                            cx={w - 11}
                            cy={12}
                            r={3}
                            fill={isSelected ? 'var(--md-on-primary)' : dotColor}
                          />
                        )}
                        <text
                          x={13}
                          y={19}
                          fontSize="10.5"
                          fontWeight="600"
                          fill={
                            isSelected
                              ? 'var(--md-on-primary)'
                              : isLit
                                ? 'var(--md-on-primary-container)'
                                : 'var(--md-on-surface)'
                          }
                        >
                          {node.label}
                        </text>
                        <text
                          x={13}
                          y={33}
                          fontSize="8.8"
                          fill={
                            isSelected
                              ? 'var(--md-on-primary)'
                              : isLit
                                ? 'var(--md-on-primary-container)'
                                : 'var(--md-on-surface-var)'
                          }
                          opacity={isSelected ? 0.85 : 0.8}
                        >
                          {expertInfo ? expertInfo.status : node.sub}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Selected Node Detail Card */}
              <div className="m3-tonal-card rounded-3xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-md-display text-sm font-semibold text-[var(--md-on-surface)]">
                      {selectedMeta?.label}
                    </div>
                    <div className="text-xs text-[var(--md-on-surface-var)]">
                      {selectedExpertInfo?.detail ||
                        `Routes through: ${linkedExperts.map((n) => n.label).join(', ') || selectedMeta?.sub}`}
                    </div>
                  </div>
                  {selectedExpertInfo && (
                    <span className="m3-nav-active rounded-full px-3 py-0.5 text-[11px] font-semibold">
                      {selectedExpertInfo.status}
                    </span>
                  )}
                </div>

                {primaryCandidate && (
                  <div className="font-md-mono flex flex-wrap items-center gap-2 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                    <span className="font-medium text-[var(--md-on-surface)]">
                      {primaryCandidate.entry.name}
                    </span>
                    <span>· {(primaryCandidate.vramMB / 1024).toFixed(1)} GB VRAM · {formatFitLabel(primaryCandidate.fit)}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {selectedNode === 't-math' || selectedNode === 't-geo' || selectedNode === 'e-cas' || selectedNode === 'e-geo' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchMode('math');
                        onClose();
                      }}
                      className="apple-pill-btn apple-pill-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                    >
                      Open Math Solver
                    </button>
                  ) : selectedNode === 't-tr' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchMode('translate');
                        onClose();
                      }}
                      className="apple-pill-btn apple-pill-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                    >
                      Open Translator
                    </button>
                  ) : null}

                  {primaryCandidate && hardware?.webGpuSupported !== false && (
                    <button
                      type="button"
                      disabled={Boolean(downloadProgress?.active) || activeModelId === primaryCandidate.resolvedId}
                      onClick={() => {
                        onLoadWebLLM(primaryCandidate.resolvedId, primaryCandidate.entry.name);
                        onClose();
                      }}
                      className="apple-pill-active apple-pill-btn rounded-full px-4 py-1.5 text-xs font-medium text-[var(--md-on-surface)] disabled:opacity-45"
                    >
                      {activeModelId === primaryCandidate.resolvedId
                        ? 'Currently active'
                        : `Use ${primaryCandidate.entry.name}`}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenModels();
                    }}
                    className="apple-glass-subtle apple-pill-btn rounded-full px-4 py-1.5 text-xs font-medium text-[var(--md-primary)] hover:bg-[var(--md-surface-high)]"
                  >
                    Open model library
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};
