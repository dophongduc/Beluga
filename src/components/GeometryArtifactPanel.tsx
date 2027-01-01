import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  X,
} from 'lucide-react';
import { GeometryDiagramData } from '../types/terminal';
import { GeometryDiagram } from './GeometryDiagram';

export interface GeometryArtifact {
  id: string;
  kind: 'svg' | 'html' | 'diagram';
  title: string;
  code?: string;
  diagram?: GeometryDiagramData;
}

const ARTIFACT_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;";

const BLOCKED_ARTIFACT_TAGS = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'meta',
  'link',
  'base',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'foreignobject',
  'audio',
  'video',
  'source',
  'track',
  'portal',
  'noscript',
  'template',
]);

const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;

function isSafeArtifactUri(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  return SAFE_RASTER_DATA_URI_RE.test(trimmed);
}

function sanitizeCssText(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/@charset[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, 'invalid(')
    .replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (_m, _q, target: string) => {
      return isSafeArtifactUri(target) ? `url("${target.trim()}")` : 'none';
    });
}

function sanitizeAttributeUrls(value: string): string {
  return value.replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (_m, _q, target: string) => {
    return isSafeArtifactUri(target) ? `url("${target.trim()}")` : 'none';
  });
}

const URL_BEARING_ATTRS = new Set([
  'fill',
  'stroke',
  'filter',
  'mask',
  'clip-path',
  'marker-start',
  'marker-mid',
  'marker-end',
]);

const BLOCKED_ATTRS = new Set([
  'srcdoc',
  'formaction',
  'action',
  'ping',
  'xlink:actuate',
  'xlink:show',
  'background',
  'poster',
]);

/**
 * Sanitize LLM-generated SVG/HTML via DOMParser before embedding in a sandbox="" iframe.
 * Combined with the strict CSP meta tag, scripts, forms, external loads, and SVG foreignObject
 * are completely blocked.
 */
function sanitizeMarkup(raw: string): string {
  if (typeof DOMParser === 'undefined') {
    return '';
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const elements = Array.from(doc.body.querySelectorAll('*'));

  for (const el of elements) {
    const tag = el.tagName.toLowerCase();
    if (BLOCKED_ARTIFACT_TAGS.has(tag)) {
      el.remove();
      continue;
    }

    if (tag === 'style') {
      el.textContent = sanitizeCssText(el.textContent ?? '');
    }

    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value;

      if (name.startsWith('on') || BLOCKED_ATTRS.has(name)) {
        el.removeAttribute(attr.name);
        continue;
      }

      if (name === 'href' || name === 'xlink:href' || name === 'src') {
        if (!isSafeArtifactUri(val)) {
          el.removeAttribute(attr.name);
        }
        continue;
      }

      if (name === 'style') {
        el.setAttribute(attr.name, sanitizeCssText(val));
        continue;
      }

      if (URL_BEARING_ATTRS.has(name) && /url\s*\(/i.test(val)) {
        el.setAttribute(attr.name, sanitizeAttributeUrls(val));
        continue;
      }

      if (/javascript:|vbscript:/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    }
  }

  return doc.body.innerHTML;
}

export function buildSrcDoc(kind: 'svg' | 'html', code: string): string {
  const safe = sanitizeMarkup(code.trim());
  if (kind === 'svg') {
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_CSP}" />
<style>
  html, body {
    margin: 0;
    padding: 16px;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-family: system-ui, -apple-system, sans-serif;
  }
  svg {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
    display: block;
  }
</style>
</head>
<body>${safe}</body>
</html>`;
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_CSP}" />
<style>
  html, body {
    margin: 0;
    padding: 16px;
    box-sizing: border-box;
    background: #ffffff;
    color: #0f172a;
    font-family: system-ui, -apple-system, sans-serif;
  }
  svg { max-width: 100%; height: auto; }
</style>
</head>
<body>${safe}</body>
</html>`;
}

/**
 * Strip <think>...</think> reasoning blocks before scanning for rendered artifacts
 * so half-drafted SVG snippets inside chain-of-thought do not pop open prematurely.
 */
function stripThinkingBlocks(content: string): string {
  const stripped = content.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openIdx = stripped.search(/<think>/i);
  return openIdx >= 0 ? stripped.slice(0, openIdx) : stripped;
}

/**
 * Extracts completed SVG or HTML artifacts from a Geometry assistant reply.
 */
export function extractGeometryArtifacts(
  messageId: string,
  content: string,
): GeometryArtifact[] {
  const visible = stripThinkingBlocks(content);
  if (!visible.trim()) return [];

  const found: GeometryArtifact[] = [];
  const fencedRegex = /```(svg|html|xml)\s*\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = fencedRegex.exec(visible)) !== null) {
    const lang = match[1].toLowerCase();
    const body = match[2].trim();
    if (!body) continue;
    if (lang === 'svg' || (lang === 'xml' && /<svg[\s>]/i.test(body))) {
      index += 1;
      found.push({
        id: `${messageId}-svg-${index}`,
        kind: 'svg',
        title: index === 1 ? 'Geometry figure' : `Geometry figure ${index}`,
        code: body,
      });
    } else if (lang === 'html') {
      index += 1;
      found.push({
        id: `${messageId}-html-${index}`,
        kind: 'html',
        title: index === 1 ? 'HTML preview' : `HTML preview ${index}`,
        code: body,
      });
    }
  }

  // Fallback: detect raw inline <svg>...</svg> emitted outside code fences
  if (found.length === 0) {
    const rawSvgRegex = /<svg\b[\s\S]*?<\/svg>/gi;
    while ((match = rawSvgRegex.exec(visible)) !== null) {
      index += 1;
      found.push({
        id: `${messageId}-rawsvg-${index}`,
        kind: 'svg',
        title: index === 1 ? 'Geometry figure' : `Geometry figure ${index}`,
        code: match[0].trim(),
      });
    }
  }

  return found;
}

interface GeometryArtifactCardProps {
  artifact: GeometryArtifact;
  active?: boolean;
  onOpen: (artifact: GeometryArtifact) => void;
}

/**
 * Compact live SVG/HTML preview card rendered inline in chat (Page Assist / AnythingLLM style),
 * with one-click expand into the Open WebUI-style right-side Artifacts panel.
 */
export const GeometryArtifactCard: React.FC<GeometryArtifactCardProps> = ({
  artifact,
  active,
  onOpen,
}) => {
  const srcDoc = useMemo(() => {
    if (artifact.kind === 'diagram' || !artifact.code) return '';
    return buildSrcDoc(artifact.kind, artifact.code);
  }, [artifact]);

  return (
    <div
      className={`m3-tonal-card overflow-hidden rounded-2xl transition-colors ${
        active ? 'border-[var(--md-primary)]' : ''
      }`}
    >
      <div className="flex h-10 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] px-3.5">
        <span className="truncate text-xs font-semibold text-[var(--md-on-surface)]">
          {artifact.title}
        </span>
        <button
          type="button"
          onClick={() => onOpen(artifact)}
          className="apple-pill-active apple-pill-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-[var(--md-primary)] shrink-0"
        >
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
          Open artifact
        </button>
      </div>

      {artifact.kind !== 'diagram' && srcDoc && (
        <div className="bg-white h-52 w-full">
          <iframe
            title={artifact.title}
            sandbox=""
            srcDoc={srcDoc}
            className="h-full w-full border-0 block"
          />
        </div>
      )}
    </div>
  );
};

interface GeometryArtifactPanelProps {
  artifact: GeometryArtifact | null;
  onClose: () => void;
}

/**
 * Open WebUI-style side Artifacts preview panel for live crisp SVG/HTML
 * geometry rendering, code inspection, copy, and download.
 */
export const GeometryArtifactPanel: React.FC<GeometryArtifactPanelProps> = ({
  artifact,
  onClose,
}) => {
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(() => {
    if (!artifact || artifact.kind === 'diagram' || !artifact.code) return '';
    return buildSrcDoc(artifact.kind, artifact.code);
  }, [artifact]);

  if (!artifact) return null;

  const hasCode = Boolean(artifact.code);

  const handleCopy = () => {
    if (!artifact.code) return;
    navigator.clipboard?.writeText(artifact.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleDownload = () => {
    if (!artifact.code) return;
    const ext = artifact.kind === 'html' ? 'html' : 'svg';
    const mime = artifact.kind === 'html' ? 'text/html' : 'image/svg+xml';
    const blob = new Blob([artifact.code], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `beluga-geometry.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label="Geometry Artifact preview"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--md-surface)]"
    >
      {/* Artifact Header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] px-4">
        <div className="min-w-0 flex items-center gap-2">
          <div className="truncate text-[13px] font-semibold text-[var(--md-on-surface)]">
            {artifact.title}
          </div>
          <span className="shrink-0 text-xs text-[var(--md-on-surface-var)]">
            · {artifact.kind === 'diagram' ? 'Interactive plot' : artifact.kind.toUpperCase()}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasCode && (
            <div className="apple-glass-subtle inline-flex rounded-full p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setView('preview')}
                className={`apple-pill-btn flex items-center gap-1 rounded-full px-3 py-1 font-medium ${
                  view === 'preview'
                    ? 'apple-pill-active text-[var(--md-primary)]'
                    : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setView('code')}
                className={`apple-pill-btn flex items-center gap-1 rounded-full px-3 py-1 font-medium ${
                  view === 'code'
                    ? 'apple-pill-active text-[var(--md-primary)]'
                    : 'text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Code2 className="h-3 w-3" aria-hidden="true" />
                Code
              </button>
            </div>
          )}

          {hasCode && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy artifact code"
                title="Copy code"
                className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--md-success)]" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                aria-label="Download artifact"
                title="Download"
                className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close artifact panel"
            title="Close"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Artifact Body */}
      <div className="min-h-0 flex-1 overflow-auto">
        {artifact.kind === 'diagram' && artifact.diagram ? (
          <div className="p-4">
            <GeometryDiagram diagram={artifact.diagram} />
          </div>
        ) : view === 'code' ? (
          <pre className="md-scroll font-md-mono h-full overflow-auto p-4 text-xs leading-relaxed text-[var(--md-on-surface)] whitespace-pre-wrap break-words">
            {artifact.code}
          </pre>
        ) : (
          <div className="h-full min-h-[280px] w-full bg-white">
            <iframe
              title={artifact.title}
              sandbox=""
              srcDoc={srcDoc}
              className="block h-full w-full border-0"
            />
          </div>
        )}
      </div>
    </aside>
  );
};
