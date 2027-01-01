export type EngineKind = 'webllm' | 'ollama' | 'openai-local';

export type WorkspaceMode = 'chat' | 'math' | 'translate';

export type TranslationTone = 'natural' | 'formal' | 'casual' | 'literal' | 'technical';

export type ThemeMode = 'dark';

export type AccentPalette = 'coral';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface GeometryPoint {
  x: number;
  y: number;
  label?: string;
  accent?: boolean;
}

export interface GeometryCircle {
  cx: number;
  cy: number;
  r: number;
  label?: string;
  dashed?: boolean;
}

export interface GeometrySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dashed?: boolean;
  label?: string;
  accent?: boolean;
}

export interface GeometryDiagramData {
  title: string;
  points: GeometryPoint[];
  polygons?: Array<{ points: Array<{ x: number; y: number }>; closed?: boolean }>;
  circles?: GeometryCircle[];
  segments?: GeometrySegment[];
  caption?: string;
}

export interface MathVerificationData {
  label: string;
  input: string;
  result: string;
  latex?: string;
  details?: string[];
  diagram?: GeometryDiagramData;
}

export type AttachmentKind = 'image' | 'file' | 'folder' | 'snippet';

export interface ChatAttachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  mimeType?: string;
  size: number;
  dataUrl?: string;
  textContent?: string;
  fileCount?: number;
  filePaths?: string[];
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  mode?: WorkspaceMode;
  model?: string;
  engine?: EngineKind;
  tokensPerSec?: number;
  tokenCount?: number;
  durationMs?: number;
  mathVerification?: MathVerificationData;
  attachments?: ChatAttachment[];
  error?: boolean;
  notice?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  customTitle?: boolean;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface AppSettings {
  theme: ThemeMode;
  accent: AccentPalette;
  soundEnabled: boolean;
  fontSize: number; // 13 to 18
  temperature: number; // 0 to 1.5
  systemPrompt: string;
}

export interface HardwareProfile {
  webGpuSupported: boolean;
  webGpuError?: string;
  adapterVendor?: string;
  adapterArchitecture?: string;
  adapterDevice?: string;
  adapterDescription?: string;
  shaderF16: boolean;
  maxBufferSizeMB: number | null;
  maxStorageBufferBindingSizeMB: number | null;
  deviceMemoryGB: number | null;
  hardwareConcurrency: number | null;
  storageQuotaGB: number | null;
  storageUsageGB: number | null;
  storageFreeGB: number | null;
  estimatedVramBudgetMB: number;
  tier: 'ultra-light' | 'compact' | 'balanced' | 'workstation';
  tierLabel: string;
  tierSummary: string;
}

export type FitRating = 'recommended' | 'compatible' | 'heavy' | 'too-large';

export interface WebLLMModelEntry {
  id: string;
  idF32?: string;
  name: string;
  family: 'Qwen' | 'Llama' | 'SmolLM2' | 'Phi' | 'Gemma' | 'DeepSeek';
  params: string;
  downloadMB: number;
  vramMB: number;
  vramF32MB?: number;
  contextLabel: string;
  description: string;
  tags: string[];
  reasoning?: boolean;
  coding?: boolean;
  math?: boolean;
  multilingual?: boolean;
}

export interface OllamaCatalogEntry {
  tag: string;
  name: string;
  family: 'Qwen' | 'Llama' | 'DeepSeek' | 'Phi' | 'Gemma' | 'IBM';
  params: string;
  diskGB: number;
  minRamGB: number;
  description: string;
  reasoning?: boolean;
  coding?: boolean;
  math?: boolean;
  multilingual?: boolean;
  vision?: boolean;
}

export interface OllamaInstalledModel {
  name: string;
  model: string;
  size: number;
  modified_at: string;
  details?: {
    parameter_size?: string;
    quantization_level?: string;
    family?: string;
  };
}

export interface DownloadProgress {
  active: boolean;
  modelId: string;
  label: string;
  progress: number; // 0 to 1
  detail: string;
  engine: EngineKind;
}
