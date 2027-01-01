import { FitRating, HardwareProfile } from '../types/terminal';

interface GPUAdapterLike {
  features: Set<string>;
  limits: {
    maxBufferSize?: number;
    maxStorageBufferBindingSize?: number;
  };
  info?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  };
  requestAdapterInfo?: () => Promise<{
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
  }>;
}

interface NavigatorExtras {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  storage?: StorageManager;
  gpu?: {
    requestAdapter: (options?: { powerPreference?: 'high-performance' | 'low-power' }) => Promise<GPUAdapterLike | null>;
  };
}

export async function detectHardwareProfile(): Promise<HardwareProfile> {
  const nav = navigator as unknown as NavigatorExtras;
  const hardwareConcurrency = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
  const deviceMemoryGB = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  let storageQuotaGB: number | null = null;
  let storageUsageGB: number | null = null;
  let storageFreeGB: number | null = null;

  try {
    if (nav.storage?.estimate) {
      const est = await nav.storage.estimate();
      if (typeof est.quota === 'number') {
        storageQuotaGB = +(est.quota / (1024 ** 3)).toFixed(2);
      }
      if (typeof est.usage === 'number') {
        storageUsageGB = +(est.usage / (1024 ** 3)).toFixed(2);
      }
      if (typeof est.quota === 'number' && typeof est.usage === 'number') {
        storageFreeGB = +Math.max(0, (est.quota - est.usage) / (1024 ** 3)).toFixed(2);
      }
    }
  } catch {
    // Storage estimate unavailable in restricted contexts.
  }

  let webGpuSupported = false;
  let webGpuError: string | undefined;
  let adapterVendor: string | undefined;
  let adapterArchitecture: string | undefined;
  let adapterDevice: string | undefined;
  let adapterDescription: string | undefined;
  let shaderF16 = false;
  let maxBufferSizeMB: number | null = null;
  let maxStorageBufferBindingSizeMB: number | null = null;

  if (!nav.gpu) {
    webGpuError = 'WebGPU API is not available in this browser. Use Chrome, Edge, or Brave for in-browser models, or connect Ollama.';
  } else {
    try {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) {
        webGpuError = 'No compatible WebGPU adapter was reported by this device. You can still connect local Ollama.';
      } else {
        webGpuSupported = true;
        shaderF16 = Boolean(adapter.features?.has?.('shader-f16'));
        if (typeof adapter.limits?.maxBufferSize === 'number') {
          maxBufferSizeMB = Math.round(adapter.limits.maxBufferSize / (1024 * 1024));
        }
        if (typeof adapter.limits?.maxStorageBufferBindingSize === 'number') {
          maxStorageBufferBindingSizeMB = Math.round(adapter.limits.maxStorageBufferBindingSize / (1024 * 1024));
        }
        const info = adapter.info ?? (await adapter.requestAdapterInfo?.());
        if (info) {
          adapterVendor = info.vendor || undefined;
          adapterArchitecture = info.architecture || undefined;
          adapterDevice = info.device || undefined;
          adapterDescription = info.description || undefined;
        }
      }
    } catch (err) {
      webGpuError = err instanceof Error ? err.message : 'Failed to initialize WebGPU adapter.';
    }
  }

  // Conservative VRAM budget calculation based on browser-reported capabilities.
  // Browsers cap navigator.deviceMemory at 8GB for privacy, so high-core devices with
  // large WebGPU maxBufferSize typically have more real memory than reported.
  let estimatedVramBudgetMB = 1800;
  if (deviceMemoryGB !== null) {
    if (deviceMemoryGB <= 2) estimatedVramBudgetMB = 700;
    else if (deviceMemoryGB <= 4) estimatedVramBudgetMB = 1500;
    else if (deviceMemoryGB < 8) estimatedVramBudgetMB = 2400;
    else estimatedVramBudgetMB = 3800;
  }

  if (webGpuSupported && maxBufferSizeMB !== null) {
    if (maxBufferSizeMB >= 2048 && (deviceMemoryGB === null || deviceMemoryGB >= 8)) {
      estimatedVramBudgetMB = Math.max(estimatedVramBudgetMB, 4200);
    }
    if (maxBufferSizeMB >= 4096 && (hardwareConcurrency ?? 0) >= 8 && (deviceMemoryGB === null || deviceMemoryGB >= 8)) {
      estimatedVramBudgetMB = Math.max(estimatedVramBudgetMB, 6200);
    }
    // Never exceed a sensible fraction of WebGPU maxStorageBufferBindingSize
    if (maxStorageBufferBindingSizeMB !== null && maxStorageBufferBindingSizeMB < 512) {
      estimatedVramBudgetMB = Math.min(estimatedVramBudgetMB, 1200);
    }
  } else if (!webGpuSupported) {
    // Still report sensible Ollama RAM tier even when WebGPU isn't present.
    if (deviceMemoryGB !== null) {
      if (deviceMemoryGB <= 4) estimatedVramBudgetMB = 1600;
      else if (deviceMemoryGB < 8) estimatedVramBudgetMB = 2800;
      else estimatedVramBudgetMB = 4800;
    } else {
      estimatedVramBudgetMB = 3200;
    }
  }

  let tier: HardwareProfile['tier'] = 'compact';
  let tierLabel = 'Compact';
  let tierSummary = 'Best suited for 0.5B to 1.7B quantized Qwen models.';

  if (estimatedVramBudgetMB < 1100) {
    tier = 'ultra-light';
    tierLabel = 'Ultra-Light';
    tierSummary = 'Best suited for 360M to 0.5B models with minimal memory use.';
  } else if (estimatedVramBudgetMB < 2600) {
    tier = 'compact';
    tierLabel = 'Compact';
    tierSummary = 'Best suited for 0.6B to 1.7B quantized Qwen, Llama, or SmolLM2 models.';
  } else if (estimatedVramBudgetMB < 5200) {
    tier = 'balanced';
    tierLabel = 'Balanced';
    tierSummary = 'Comfortable with 1.5B to 4B Qwen3/Qwen2.5 models in browser or 7B in Ollama.';
  } else {
    tier = 'workstation';
    tierLabel = 'Workstation';
    tierSummary = 'Capable of 4B to 8B Qwen models in WebGPU or 7B to 14B via local Ollama.';
  }

  return {
    webGpuSupported,
    webGpuError,
    adapterVendor,
    adapterArchitecture,
    adapterDevice,
    adapterDescription,
    shaderF16,
    maxBufferSizeMB,
    maxStorageBufferBindingSizeMB,
    deviceMemoryGB,
    hardwareConcurrency,
    storageQuotaGB,
    storageUsageGB,
    storageFreeGB,
    estimatedVramBudgetMB,
    tier,
    tierLabel,
    tierSummary,
  };
}

export function rateWebLLMModelFit(vramMB: number, profile: HardwareProfile): FitRating {
  const budget = profile.estimatedVramBudgetMB;
  if (vramMB <= budget * 0.68 && vramMB >= budget * 0.16) return 'recommended';
  if (vramMB <= budget * 0.92) return 'compatible';
  if (vramMB <= budget * 1.25) return 'heavy';
  return 'too-large';
}

export function rateOllamaModelFit(minRamGB: number, profile: HardwareProfile): FitRating {
  const mem = profile.deviceMemoryGB;
  const cores = profile.hardwareConcurrency ?? 4;
  // Browsers cap deviceMemory at 8 GB, so treat 8 GB + >=8 cores as capable of larger local models.
  const effectiveRamGB = mem === null ? 8 : mem >= 8 && cores >= 8 ? 16 : mem;
  if (minRamGB <= effectiveRamGB * 0.5 && minRamGB >= Math.min(2, effectiveRamGB * 0.12)) return 'recommended';
  if (minRamGB <= effectiveRamGB * 0.85) return 'compatible';
  if (minRamGB <= effectiveRamGB * 1.25) return 'heavy';
  return 'too-large';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** i;
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

export function formatFitLabel(fit: FitRating): string {
  switch (fit) {
    case 'recommended':
      return 'Best fit';
    case 'compatible':
      return 'Fits device';
    case 'heavy':
      return 'May be slow';
    case 'too-large':
      return 'Above estimate';
  }
}

export interface DeviceModelRecommendation {
  chatTag: string;
  geometryTag: string;
  visionTag: string;
  summary: string;
  lowSpecTip?: string;
}

export function getRecommendedModels(profile: HardwareProfile): DeviceModelRecommendation {
  const mem = profile.deviceMemoryGB;
  const cores = profile.hardwareConcurrency ?? 4;
  const effectiveRamGB = mem === null ? 8 : mem >= 8 && cores >= 8 ? 16 : mem;

  if (effectiveRamGB <= 4 || profile.tier === 'ultra-light') {
    return {
      chatTag: 'qwen2.5:0.5b',
      geometryTag: 'deepseek-r1:1.5b',
      visionTag: 'granite3.2-vision:2b',
      summary:
        'Low-RAM device detected. Use tiny models (0.5B–1.5B) for chat and proofs, and IBM Granite 3.2 Vision 2B for reading images.',
      lowSpecTip: 'Close extra browser tabs before loading vision models on 4 GB RAM.',
    };
  }

  if (effectiveRamGB <= 8 || profile.tier === 'compact') {
    return {
      chatTag: 'qwen2.5:3b',
      geometryTag: 'deepseek-r1:1.5b',
      visionTag: 'granite3.2-vision:2b',
      summary:
        'Great match for 8 GB laptops (like Dell XPS 13 9360). Pair IBM Granite 3.2 Vision 2B for images with DeepSeek R1 1.5B for proofs.',
    };
  }

  if (profile.tier === 'balanced') {
    return {
      chatTag: 'qwen3:4b',
      geometryTag: 'deepseek-r1:1.5b',
      visionTag: 'ibm/granite3.3-vision:2b',
      summary:
        'Balanced specs detected. Run Qwen 3 4B for chat, DeepSeek R1 1.5B for fast proofs, and IBM Granite 3.3 Vision 2B for images.',
    };
  }

  return {
    chatTag: 'qwen3:8b',
    geometryTag: 'deepseek-r1:7b',
    visionTag: 'ibm/granite3.3-vision:2b',
    summary:
      'High-spec device detected. Run Qwen 3 8B for chat, DeepSeek R1 7B for deep proofs, and IBM Granite 3.3 Vision 2B for image reading.',
  };
}

