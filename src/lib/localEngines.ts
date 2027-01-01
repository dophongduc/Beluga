import type { MLCEngineInterface, InitProgressReport } from '@mlc-ai/web-llm';
import { OllamaInstalledModel } from '../types/terminal';

let webllmModulePromise: Promise<typeof import('@mlc-ai/web-llm')> | null = null;
let activeEngine: MLCEngineInterface | null = null;
let activeWebLLMModelId: string | null = null;

function loadWebLLM() {
  if (!webllmModulePromise) {
    webllmModulePromise = import('@mlc-ai/web-llm');
  }
  return webllmModulePromise;
}

export function getActiveWebLLMModelId(): string | null {
  return activeWebLLMModelId;
}

export async function checkWebLLMCachedModels(modelIds: string[]): Promise<Record<string, boolean>> {
  const results: Record<string, boolean> = {};
  try {
    const webllm = await loadWebLLM();
    await Promise.all(
      modelIds.map(async (id) => {
        try {
          results[id] = await webllm.hasModelInCache(id);
        } catch {
          results[id] = false;
        }
      }),
    );
  } catch {
    for (const id of modelIds) {
      results[id] = false;
    }
  }
  return results;
}

export async function loadWebLLMModel(
  modelId: string,
  onProgress: (report: { progress: number; text: string }) => void,
): Promise<void> {
  const webllm = await loadWebLLM();

  if (activeEngine && activeWebLLMModelId === modelId) {
    onProgress({ progress: 1, text: 'Model already loaded in memory.' });
    return;
  }

  if (activeEngine) {
    try {
      await activeEngine.unload();
    } catch {
      // Ignore cleanup error when switching models.
    }
    activeEngine = null;
    activeWebLLMModelId = null;
  }

  const initProgressCallback = (report: InitProgressReport) => {
    const pct = typeof report.progress === 'number' ? Math.max(0, Math.min(1, report.progress)) : 0;
    onProgress({
      progress: pct,
      text: report.text || `Loading ${modelId} (${Math.round(pct * 100)}%)`,
    });
  };

  activeEngine = await webllm.CreateMLCEngine(modelId, {
    initProgressCallback,
    logLevel: 'WARN',
  });
  activeWebLLMModelId = modelId;
}

export async function unloadWebLLMModel(): Promise<void> {
  if (activeEngine) {
    try {
      await activeEngine.unload();
    } catch {
      // Ignore unload errors.
    }
    activeEngine = null;
    activeWebLLMModelId = null;
  }
}

export async function deleteWebLLMCachedModel(modelId: string): Promise<void> {
  const webllm = await loadWebLLM();
  if (activeWebLLMModelId === modelId) {
    await unloadWebLLMModel();
  }
  await webllm.deleteModelAllInfoInCache(modelId);
}

export async function interruptWebLLMGeneration(): Promise<void> {
  if (activeEngine) {
    try {
      await activeEngine.interruptGenerate();
    } catch {
      // Ignore interrupt errors.
    }
  }
}

export interface ChatApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[];
}

export interface StreamChatParams {
  messages: ChatApiMessage[];
  temperature: number;
  signal: AbortSignal;
  onToken: (delta: string) => void;
}

export async function streamWebLLMChat(params: StreamChatParams): Promise<{ tokenCount: number; durationMs: number }> {
  if (!activeEngine) {
    throw new Error('No browser WebGPU model is loaded yet. Open Models to download and load one.');
  }

  const start = performance.now();
  let tokenCount = 0;

  const abortHandler = () => {
    try {
      activeEngine?.interruptGenerate();
    } catch {
      // Ignore interrupt errors.
    }
  };
  params.signal.addEventListener('abort', abortHandler, { once: true });

  try {
    const webllmMessages = params.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const stream = await activeEngine.chat.completions.create({
      messages: webllmMessages,
      temperature: params.temperature,
      stream: true,
    });

    for await (const chunk of stream) {
      if (params.signal.aborted) break;
      const delta = chunk.choices?.[0]?.delta?.content ?? '';
      if (delta) {
        tokenCount += 1;
        params.onToken(delta);
      }
    }
  } finally {
    params.signal.removeEventListener('abort', abortHandler);
  }

  return { tokenCount, durationMs: Math.max(1, performance.now() - start) };
}

/* ---------------- Ollama Local Daemon API ---------------- */

export function getSafePageOrigin(): string {
  if (typeof window === 'undefined') return 'http://localhost:3000';
  try {
    const parsed = new URL(window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to localhost when origin cannot be parsed (e.g., sandboxed/opaque origin)
  }
  return 'http://localhost:3000';
}

export function validateLocalEndpointUrl(
  rawUrl: string,
): { ok: true; url: string; isLocalHost: boolean } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a server URL (for example http://127.0.0.1:11434).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid server URL format. Use http:// or https://.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// server URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Server URL must not include embedded credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isLocalHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local');

  const path = parsed.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${parsed.origin}${path}`, isLocalHost };
}

function assertValidEndpointUrl(rawUrl: string): string {
  const check = validateLocalEndpointUrl(rawUrl);
  if (!check.ok) {
    throw new Error(check.error);
  }
  return check.url;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function listOllamaModels(baseUrl: string, timeoutMs = 4500): Promise<OllamaInstalledModel[]> {
  const safeBase = assertValidEndpointUrl(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${safeBase}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Ollama returned HTTP ${res.status}.`);
    }
    const data = (await res.json()) as { models?: OllamaInstalledModel[] };
    return Array.isArray(data.models) ? data.models : [];
  } finally {
    clearTimeout(timer);
  }
}

export async function pullOllamaModel(
  baseUrl: string,
  modelTag: string,
  signal: AbortSignal,
  onProgress: (info: { progress: number; status: string; completed?: number; total?: number }) => void,
): Promise<void> {
  const safeBase = assertValidEndpointUrl(baseUrl);
  const res = await fetch(`${safeBase}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: modelTag.trim(), stream: true }),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Ollama pull failed with HTTP ${res.status}.`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let parsed: { status?: string; total?: number; completed?: number; error?: string };
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      const progress =
        typeof parsed.total === 'number' && parsed.total > 0 && typeof parsed.completed === 'number'
          ? Math.max(0, Math.min(1, parsed.completed / parsed.total))
          : parsed.status === 'success'
            ? 1
            : 0;
      onProgress({
        progress,
        status: parsed.status || 'Downloading...',
        completed: parsed.completed,
        total: parsed.total,
      });
    }
  }
}

export async function deleteOllamaModel(baseUrl: string, modelTag: string): Promise<void> {
  const safeBase = assertValidEndpointUrl(baseUrl);
  const res = await fetch(`${safeBase}/api/delete`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: modelTag }),
  });
  if (!res.ok) {
    throw new Error(`Failed to remove ${modelTag} (HTTP ${res.status}).`);
  }
}

export async function streamOllamaChat(
  baseUrl: string,
  model: string,
  params: StreamChatParams,
): Promise<{ tokenCount: number; durationMs: number }> {
  const start = performance.now();
  let tokenCount = 0;

  const ollamaMessages = params.messages.map((m) => {
    if (!m.images?.length) {
      return { role: m.role, content: m.content };
    }
    const stripped = m.images.map((url) => {
      const idx = url.indexOf(',');
      return idx >= 0 ? url.slice(idx + 1) : url;
    });
    return { role: m.role, content: m.content, images: stripped };
  });

  const safeBase = assertValidEndpointUrl(baseUrl);
  const res = await fetch(`${safeBase}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: ollamaMessages,
      stream: true,
      options: { temperature: params.temperature },
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Ollama chat failed with HTTP ${res.status}. Verify the server is running and CORS allows this origin.`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let parsed: {
        message?: { content?: string; thinking?: string };
        error?: string;
        eval_count?: number;
        done?: boolean;
      };
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      const text = parsed.message?.content ?? '';
      if (text) {
        tokenCount += 1;
        params.onToken(text);
      }
      if (parsed.done && typeof parsed.eval_count === 'number' && parsed.eval_count > 0) {
        tokenCount = parsed.eval_count;
      }
    }
  }

  return { tokenCount, durationMs: Math.max(1, performance.now() - start) };
}

/* ---------------- OpenAI-Compatible Local Server (llama.cpp / LM Studio) ---------------- */

export async function listOpenAICompatModels(baseUrl: string, timeoutMs = 4500): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const clean = assertValidEndpointUrl(baseUrl);
    const endpoint = clean.endsWith('/v1') ? `${clean}/models` : `${clean}/v1/models`;
    const res = await fetch(endpoint, { method: 'GET', signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Local server returned HTTP ${res.status}.`);
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    return Array.isArray(data.data) ? data.data.map((m) => m.id).filter((id): id is string => Boolean(id)) : [];
  } finally {
    clearTimeout(timer);
  }
}

export async function streamOpenAICompatChat(
  baseUrl: string,
  model: string,
  params: StreamChatParams,
): Promise<{ tokenCount: number; durationMs: number }> {
  const start = performance.now();
  let tokenCount = 0;

  const clean = assertValidEndpointUrl(baseUrl);
  const endpoint = clean.endsWith('/v1') ? `${clean}/chat/completions` : `${clean}/v1/chat/completions`;
  const openaiMessages = params.messages.map((m) => {
    if (!m.images?.length) {
      return { role: m.role, content: m.content };
    }
    return {
      role: m.role,
      content: [
        { type: 'text', text: m.content },
        ...m.images.map((url) => ({ type: 'image_url', image_url: { url } })),
      ],
    };
  });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: openaiMessages,
      temperature: params.temperature,
      stream: true,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Local server returned HTTP ${res.status}. Check endpoint URL and CORS settings.`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') break;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = parsed.choices?.[0]?.delta?.content ?? '';
        if (delta) {
          tokenCount += 1;
          params.onToken(delta);
        }
      } catch {
        // Ignore malformed SSE lines.
      }
    }
  }

  return { tokenCount, durationMs: Math.max(1, performance.now() - start) };
}
