import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  WifiOff,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { getSafePageOrigin } from '../lib/localEngines';

type TargetOS = 'windows' | 'macos' | 'linux';

interface OfflineSetupPanelProps {
  ollamaConnected: boolean | null;
  hasDeepSeekR1: boolean;
  hasGraniteVision?: boolean;
  recommendedVisionTag?: string;
  cachedWebLLMCount: number;
  onCheckOllama: () => void;
}

function detectOS(): TargetOS {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux') && !ua.includes('android')) return 'linux';
  return 'windows';
}

function buildSetupScript(
  os: TargetOS,
  origin: string,
  visionTag: string,
): { filename: string; content: string } {
  const origins =
    origin === 'http://localhost:3000'
      ? 'http://localhost:3000,http://127.0.0.1:3000'
      : `${origin},http://localhost:3000,http://127.0.0.1:3000`;

  if (os === 'windows') {
    return {
      filename: 'setup-beluga-local.ps1',
      content: [
        '# Beluga Offline Local Setup (Windows PowerShell)',
        '# Run this once while connected to Wi-Fi. Afterwards everything works offline.',
        'Write-Host "Checking for Ollama..." -ForegroundColor Cyan',
        'if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {',
        '  Write-Host "Installing Ollama via winget..." -ForegroundColor Yellow',
        '  winget install -e --id Ollama.Ollama --accept-source-agreements --accept-package-agreements',
        '  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")',
        '}',
        '',
        '# Set access only for this session so other sites cannot reach local Ollama permanently.',
        `$env:OLLAMA_ORIGINS = "${origins}"`,
        '',
        'Write-Host "Starting Ollama and pulling deepseek-r1:1.5b (~1.1 GB)..." -ForegroundColor Cyan',
        'Start-Process ollama -ArgumentList "serve" -WindowStyle Hidden',
        'Start-Sleep -Seconds 3',
        'ollama pull deepseek-r1:1.5b',
        '',
        `$installVision = Read-Host "Download ${visionTag} to read math/geometry photos offline (~2.4 GB)? [Y/n]"`,
        'if ($installVision -ne "n" -and $installVision -ne "N") {',
        `  ollama pull ${visionTag}`,
        '}',
        '',
        '$installWebUI = Read-Host "Optional: Install Open WebUI via Python (pip)? [y/N]"',
        'if ($installWebUI -eq "y" -or $installWebUI -eq "Y") {',
        '  pip install open-webui',
        '  Write-Host "Run anytime with: open-webui serve" -ForegroundColor Green',
        '}',
        '',
        `Write-Host "Done! Next time start Ollama offline with: \`$env:OLLAMA_ORIGINS=\\"${origins}\\"; ollama serve" -ForegroundColor Green`,
        '',
      ].join('\r\n'),
    };
  }

  return {
    filename: 'setup-beluga-local.sh',
    content: [
      '#!/usr/bin/env bash',
      '# Beluga Offline Local Setup (macOS / Linux)',
      '# Run this once while connected to Wi-Fi. Afterwards everything works offline.',
      'set -e',
      '',
      'if ! command -v ollama >/dev/null 2>&1; then',
      os === 'macos'
        ? '  echo "Installing Ollama via Homebrew..." && brew install ollama'
        : '  echo "Installing Ollama..." && curl -fsSL https://ollama.com/install.sh | sh',
      'fi',
      '',
      `export OLLAMA_ORIGINS="${origins}"`,
      'echo "Pulling deepseek-r1:1.5b (~1.1 GB) for offline geometry proofs..."',
      '(ollama serve >/dev/null 2>&1 &) || true',
      'sleep 2',
      'ollama pull deepseek-r1:1.5b',
      '',
      `read -r -p "Download ${visionTag} to read math/geometry photos offline (~2.4 GB)? [Y/n] " VISION_REPLY`,
      'if [[ ! "$VISION_REPLY" =~ ^[Nn]$ ]]; then',
      `  ollama pull ${visionTag}`,
      'fi',
      '',
      'read -r -p "Optional: Install Open WebUI via Python (pip)? [y/N] " REPLY',
      'if [[ "$REPLY" =~ ^[Yy]$ ]]; then',
      '  pip install open-webui',
      '  echo "Run anytime with: open-webui serve"',
      'fi',
      '',
      `echo "Done! Next time start Ollama offline with: OLLAMA_ORIGINS=\\"${origins}\\" ollama serve"`,
      '',
    ].join('\n'),
  };
}

interface CopyRowProps {
  id: string;
  label?: string;
  command: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

const CopyCommandRow: React.FC<CopyRowProps> = ({ id, label, command, copiedId, onCopy }) => (
  <div className="space-y-1">
    {label && <div className="px-0.5 text-[11px] font-medium text-[var(--md-on-surface-var)]">{label}</div>}
    <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3.5 py-2">
      <code className="font-md-mono min-w-0 flex-1 truncate text-[11px] text-[var(--md-on-surface)] select-all">
        {command}
      </code>
      <button
        type="button"
        onClick={() => onCopy(id, command)}
        aria-label={`Copy ${label || 'command'}`}
        className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-primary)]"
      >
        {copiedId === id ? (
          <Check className="h-3.5 w-3.5 text-[var(--md-success)]" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  </div>
);

export const OfflineSetupPanel: React.FC<OfflineSetupPanelProps> = ({
  ollamaConnected,
  hasDeepSeekR1,
  hasGraniteVision = false,
  recommendedVisionTag = 'granite3.2-vision:2b',
  cachedWebLLMCount,
  onCheckOllama,
}) => {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [os, setOs] = useState<TargetOS>(() => detectOS());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [swReady, setSwReady] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (navigator.serviceWorker.controller) {
      setSwReady(true);
      return;
    }
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg?.active) setSwReady(true);
      })
      .catch(() => {});
  }, []);

  const origin = useMemo(() => getSafePageOrigin(), []);

  const installOllamaCmd =
    os === 'windows'
      ? 'winget install -e --id Ollama.Ollama'
      : os === 'macos'
        ? 'brew install ollama'
        : 'curl -fsSL https://ollama.com/install.sh | sh';

  const startOllamaCmd =
    os === 'windows'
      ? `$env:OLLAMA_ORIGINS="${origin},http://localhost:3000"; ollama serve`
      : `OLLAMA_ORIGINS="${origin},http://localhost:3000" ollama serve`;

  const ollamaDownloadUrl =
    os === 'windows'
      ? 'https://ollama.com/download/windows'
      : os === 'macos'
        ? 'https://ollama.com/download/mac'
        : 'https://ollama.com/download/linux';

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const handleDownloadScript = () => {
    const { filename, content } = buildSetupScript(os, origin, recommendedVisionTag);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="space-y-4">
      {/* Offline Status Summary */}
      <div className="m3-tonal-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
            <WifiOff className="h-4 w-4 text-[var(--md-primary)]" aria-hidden="true" />
            <span>Offline readiness</span>
          </div>
          <span
            className={`font-md-mono rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
              isOnline
                ? 'border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] text-[var(--md-on-surface-var)]'
                : 'border-[var(--md-success)]/40 bg-[var(--md-success-container)] text-[var(--md-on-success-container)]'
            }`}
          >
            {isOnline ? 'Online' : 'Offline mode'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">App cache</div>
            <div className="font-md-mono truncate font-semibold text-[var(--md-on-surface)]">
              {swReady ? 'Ready' : 'First visit'}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">WebGPU</div>
            <div className="font-md-mono truncate font-semibold text-[var(--md-on-surface)]">
              {cachedWebLLMCount > 0 ? `${cachedWebLLMCount} cached` : 'None yet'}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-var)]">Ollama</div>
            <div className="font-md-mono truncate font-semibold text-[var(--md-on-surface)]">
              {hasDeepSeekR1 && hasGraniteVision
                ? 'Proof + Vision'
                : hasGraniteVision
                  ? 'Vision ready'
                  : hasDeepSeekR1
                    ? 'r1:1.5b ready'
                    : ollamaConnected
                      ? 'Connected'
                      : 'Not linked'}
            </div>
          </div>
        </div>

        <p className="px-0.5 text-xs leading-relaxed text-[var(--md-on-surface-var)]">
          Built-in math, geometry plots, SVG artifact previews, and chat history work without Wi-Fi.
          Install the app and download a model once while online so AI answers also work offline.
        </p>

        {/* Install Beluga as an Offline App */}
        {!isInstalled && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-[var(--md-on-surface)]">Install Beluga on this device</div>
              <div className="text-[11px] text-[var(--md-on-surface-var)]">
                {isInstallable
                  ? 'Launch like a desktop or phone app without Wi-Fi.'
                  : isIOS
                    ? 'In Safari tap Share, then Add to Home Screen.'
                    : 'Use Chrome or Edge menu -> Install Beluga / Save as app.'}
              </div>
            </div>
            {isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="apple-pill-btn apple-pill-primary inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Install
              </button>
            )}
          </div>
        )}
      </div>

      {/* OS Toggle + One-Time Local Setup */}
      <div className="m3-tonal-card rounded-3xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
            <Laptop className="h-4 w-4 text-[var(--md-primary)]" aria-hidden="true" />
            <span>Set up local AI (once)</span>
          </div>
          <div className="apple-glass-subtle inline-flex rounded-full p-1 text-[11px]">
            {(
              [
                { id: 'windows', label: 'Windows' },
                { id: 'macos', label: 'macOS' },
                { id: 'linux', label: 'Linux' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOs(item.id)}
                className={`apple-pill-btn rounded-full px-3 py-1 font-medium ${
                  os === item.id
                    ? 'apple-pill-active text-[var(--md-primary)]'
                    : 'text-[var(--md-on-surface-var)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <CopyCommandRow
          id="install-ollama"
          label="1. Install Ollama"
          command={installOllamaCmd}
          copiedId={copiedId}
          onCopy={handleCopy}
        />
        <CopyCommandRow
          id="pull-r1"
          label="2. Download deepseek-r1:1.5b (geometry proofs · ~1.1 GB)"
          command="ollama pull deepseek-r1:1.5b"
          copiedId={copiedId}
          onCopy={handleCopy}
        />
        <CopyCommandRow
          id="pull-granite-vision"
          label="3. Download IBM Granite Vision (read images · ~2.4 GB)"
          command={`ollama pull ${recommendedVisionTag}`}
          copiedId={copiedId}
          onCopy={handleCopy}
        />
        <CopyCommandRow
          id="start-ollama"
          label="4. Allow Beluga to connect offline"
          command={startOllamaCmd}
          copiedId={copiedId}
          onCopy={handleCopy}
        />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleDownloadScript}
            className="apple-pill-btn apple-pill-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download {os === 'windows' ? '.ps1' : '.sh'} setup script
          </button>
          <a
            href={ollamaDownloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="apple-glass-subtle apple-pill-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium text-[var(--md-on-surface)] hover:text-[var(--md-primary)]"
          >
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
            Ollama installer
            <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={onCheckOllama}
            className="m3-nav-active apple-pill-btn rounded-full px-4 py-2 text-xs font-medium"
          >
            Test connection
          </button>
        </div>

        <p className="px-0.5 text-[11px] leading-relaxed text-[var(--md-on-surface-var)]">
          Tip: If you don&apos;t have Wi-Fi at school or work, run the downloaded script once at home.
          After that, turn off Wi-Fi and Beluga + Ollama continue working locally.
        </p>
      </div>

      {/* Optional Companion Apps (Just in Case) */}
      <div className="m3-tonal-card rounded-3xl p-4 space-y-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--md-on-surface)]">
            Optional geometry apps
          </h3>
          <p className="mt-0.5 text-xs text-[var(--md-on-surface-var)]">
            Beluga already has built-in live SVG Artifacts, or you can install any of these as a backup.
          </p>
        </div>

        <div className="space-y-2.5">
          {/* Open WebUI */}
          <div className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--md-on-surface)]">
                  Open WebUI (Python)
                </div>
                <div className="text-[11px] text-[var(--md-on-surface-var)]">
                  Lightweight chat + Artifacts panel without Docker.
                </div>
              </div>
              <a
                href="https://github.com/open-webui/open-webui"
                target="_blank"
                rel="noopener noreferrer"
                className="apple-glass-subtle apple-pill-btn inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--md-primary)]"
              >
                Docs
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
            <CopyCommandRow
              id="open-webui"
              command="pip install open-webui && open-webui serve"
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </div>

          {/* Page Assist */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--md-on-surface)]">
                Page Assist (Browser extension)
              </div>
              <div className="text-[11px] text-[var(--md-on-surface-var)]">
                Chrome/Edge extension that connects directly to Ollama with SVG/HTML preview.
              </div>
            </div>
            <a
              href="https://chromewebstore.google.com/detail/page-assist-a-web-ui-for/jfgfiigpkhlkbnfnbobbkinehhfdhndo"
              target="_blank"
              rel="noopener noreferrer"
              className="apple-glass-subtle apple-pill-btn inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-[var(--md-primary)]"
            >
              Install
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          {/* AnythingLLM Desktop */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--md-on-surface)]">
                AnythingLLM Desktop
              </div>
              <div className="text-[11px] text-[var(--md-on-surface-var)]">
                Standalone app with zero Python or Docker setup required.
              </div>
            </div>
            <a
              href="https://anythingllm.com/download"
              target="_blank"
              rel="noopener noreferrer"
              className="apple-glass-subtle apple-pill-btn inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-[var(--md-primary)]"
            >
              Download
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
