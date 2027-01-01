import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  PenLine,
  RotateCcw,
  X,
} from 'lucide-react';
import { buildSrcDoc } from './GeometryArtifactPanel';
import { MessageContent } from './MessageContent';

export interface CanvasDocument {
  id: string;
  messageId?: string;
  title: string;
  kind: 'document' | 'code';
  language?: string;
  content: string;
  originalContent: string;
  updatedAt: number;
}

export interface CanvasIntent {
  kind: 'document' | 'code';
  title: string;
  language?: string;
}

const CODE_EXT_MAP: Record<string, string> = {
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  python: 'py',
  py: 'py',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  json: 'json',
  svg: 'svg',
  xml: 'xml',
  sql: 'sql',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  zsh: 'sh',
  powershell: 'ps1',
  ps1: 'ps1',
  rust: 'rs',
  rs: 'rs',
  go: 'go',
  java: 'java',
  kotlin: 'kt',
  c: 'c',
  cpp: 'cpp',
  csharp: 'cs',
  cs: 'cs',
  php: 'php',
  ruby: 'rb',
  swift: 'swift',
  yaml: 'yml',
  yml: 'yml',
  toml: 'toml',
  markdown: 'md',
  md: 'md',
  text: 'txt',
};

function stripThinkingBlocks(content: string): string {
  const stripped = content.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openIdx = stripped.search(/<think>/i);
  return (openIdx >= 0 ? stripped.slice(0, openIdx) : stripped).trim();
}

function makeShortTitle(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/^(please|can you|could you|help me|i need you to|let'?s)\s+/i, '')
    .replace(/^(write|draft|compose|create|build|generate|code|implement|refactor|rewrite|make|produce)\s+(me\s+)?(a|an|the|some)?\s*/i, '')
    .replace(/[:.\n][\s\S]*$/, '')
    .trim();
  if (!cleaned) return fallback;
  const titled = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return titled.length > 42 ? `${titled.slice(0, 41).trimEnd()}…` : titled;
}

const CODE_INTENT_RE =
  /\b(code|script|program|function|class|component|hook|api|endpoint|sql|query|regex|html|css|tailwind|react|next\.?js|typescript|javascript|python|rust|golang|java|c\+\+|bash|shell|powershell|dockerfile|json|yaml|schema|webpage|website|landing page|dashboard|game|calculator|snippet|algorithm)\b/i;

const ACTION_VERB_RE =
  /^\s*(?:please\s+|can you\s+|could you\s+|help me\s+|i want you to\s+|i need you to\s+)?(write|draft|compose|create|build|generate|code|implement|refactor|rewrite|make|author|outline|edit|polish)\b/i;

const DOC_INTENT_RE =
  /\b(essay|article|blog|post|email|letter|cover letter|resume|cv|story|poem|speech|script|readme|documentation|docs|guide|tutorial|proposal|report|memo|newsletter|announcement|press release|summary|notes|checklist|plan|outline|spec|prd|copy|bio|description|review|draft)\b/i;

/**
 * Detects whether a user prompt is asking to write or code something that benefits
 * from opening the side-by-side Canvas.
 */
export function detectCanvasIntent(prompt: string): CanvasIntent | null {
  const trimmed = prompt.trim();
  if (trimmed.length < 10) return null;

  const hasVerb = ACTION_VERB_RE.test(trimmed);
  const hasCode = CODE_INTENT_RE.test(trimmed);
  const hasDoc = DOC_INTENT_RE.test(trimmed);

  if (hasVerb && hasCode) {
    return {
      kind: 'code',
      title: makeShortTitle(trimmed, 'Code draft'),
    };
  }
  if (hasVerb && hasDoc) {
    return {
      kind: 'document',
      title: makeShortTitle(trimmed, 'Document'),
    };
  }
  // Phrases like "rewrite this email...", "write about..."
  if (/^\s*(write|draft|compose|rewrite)\s+/i.test(trimmed) && trimmed.length >= 16) {
    return {
      kind: hasCode ? 'code' : 'document',
      title: makeShortTitle(trimmed, hasCode ? 'Code draft' : 'Writing draft'),
    };
  }

  return null;
}

/**
 * Extracts a live Canvas document from an assistant reply (ignoring <think> blocks).
 * Picks the largest fenced code block when present; otherwise uses the prose body
 * if the prompt requested writing/drafting.
 */
export function extractCanvasFromAssistant(
  messageId: string,
  content: string,
  intent?: CanvasIntent | null,
): CanvasDocument | null {
  const visible = stripThinkingBlocks(content);
  if (!visible) return null;

  const blocks: Array<{ lang: string; code: string }> = [];
  const closedRe = /```([\w+-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let lastEnd = 0;

  while ((match = closedRe.exec(visible)) !== null) {
    blocks.push({
      lang: (match[1] || 'text').toLowerCase(),
      code: match[2].replace(/\n$/, ''),
    });
    lastEnd = closedRe.lastIndex;
  }

  // Handle streaming unclosed fence so code appears live in Canvas while typing
  if (lastEnd < visible.length) {
    const tail = visible.slice(lastEnd);
    const openMatch = tail.match(/```([\w+-]*)\n([\s\S]*)$/);
    if (openMatch) {
      blocks.push({
        lang: (openMatch[1] || 'text').toLowerCase(),
        code: openMatch[2],
      });
    }
  }

  if (blocks.length > 0) {
    const best = blocks.reduce((acc, cur) => (cur.code.length > acc.code.length ? cur : acc));
    const lineCount = best.code.split('\n').length;
    const isPreviewable =
      best.lang === 'html' ||
      best.lang === 'htm' ||
      best.lang === 'svg' ||
      (best.lang === 'xml' && /<svg[\s>]/i.test(best.code));

    if (intent?.kind === 'code' || isPreviewable || lineCount >= 5) {
      return {
        id: `canvas-${messageId}`,
        messageId,
        title: intent?.title || (isPreviewable ? `${best.lang.toUpperCase()} Preview` : `${best.lang.toUpperCase()} Snippet`),
        kind: 'code',
        language: best.lang || 'text',
        content: best.code,
        originalContent: best.code,
        updatedAt: Date.now(),
      };
    }
  }

  if (intent) {
    return {
      id: `canvas-${messageId}`,
      messageId,
      title: intent.title,
      kind: intent.kind,
      language: intent.kind === 'code' ? intent.language || 'text' : undefined,
      content: visible,
      originalContent: visible,
      updatedAt: Date.now(),
    };
  }

  return null;
}

function isPreviewableCode(lang: string | undefined, content: string): boolean {
  const l = (lang || '').toLowerCase();
  if (l === 'html' || l === 'htm' || l === 'svg') return true;
  if (l === 'xml' && /<svg[\s>]/i.test(content)) return true;
  return false;
}

interface CanvasPanelProps {
  doc: CanvasDocument;
  expanded: boolean;
  isStreaming?: boolean;
  showSidebarToggle?: boolean;
  hideSidebarToggleOnDesktop?: boolean;
  onOpenSidebar?: () => void;
  onChange: (patch: Partial<Pick<CanvasDocument, 'title' | 'content' | 'kind' | 'language'>>) => void;
  onReset: () => void;
  onToggleExpand: () => void;
  onClose: () => void;
}

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  doc,
  expanded,
  isStreaming,
  showSidebarToggle,
  hideSidebarToggleOnDesktop,
  onOpenSidebar,
  onChange,
  onReset,
  onToggleExpand,
  onClose,
}) => {
  const canPreviewCode = doc.kind === 'code' && isPreviewableCode(doc.language, doc.content);
  const [codeView, setCodeView] = useState<'code' | 'preview'>('code');
  const [docView, setDocView] = useState<'preview' | 'edit'>('preview');
  const [copied, setCopied] = useState(false);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const isEdited = doc.content !== doc.originalContent;

  const lineCount = useMemo(() => {
    if (!doc.content) return 1;
    return doc.content.split('\n').length;
  }, [doc.content]);

  const wordCount = useMemo(() => {
    const trimmed = doc.content.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [doc.content]);

  const previewSrcDoc = useMemo(() => {
    if (!canPreviewCode) return '';
    const lang = (doc.language || '').toLowerCase();
    return buildSrcDoc(lang === 'svg' || lang === 'xml' ? 'svg' : 'html', doc.content);
  }, [canPreviewCode, doc.content, doc.language]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(doc.content).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleDownload = () => {
    const slug = doc.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'canvas';
    const ext =
      doc.kind === 'code'
        ? CODE_EXT_MAP[(doc.language || 'text').toLowerCase()] ?? 'txt'
        : 'md';
    const mime =
      ext === 'html'
        ? 'text/html'
        : ext === 'svg'
          ? 'image/svg+xml'
          : ext === 'json'
            ? 'application/json'
            : ext === 'md'
              ? 'text/markdown'
              : 'text/plain';

    const blob = new Blob([doc.content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCodeKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${doc.content.slice(0, start)}  ${doc.content.slice(end)}`;
      onChange({ content: next });
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const activeCodeView = canPreviewCode ? codeView : 'code';

  return (
    <section
      aria-label="Canvas workspace"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--md-surface)] text-[var(--md-on-surface)]"
    >
      {/* Header Toolbar */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] px-3 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {showSidebarToggle && onOpenSidebar && (
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-label="Open navigation sidebar"
              title="Open sidebar"
              className={`apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] text-[var(--md-on-surface-var)] hover:border-[var(--accent-border)] hover:text-[var(--md-on-surface)] ${
                hideSidebarToggleOnDesktop ? 'lg:hidden' : ''
              }`}
            >
              <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
            {doc.kind === 'code' ? (
              <Code2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <FileText className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => onChange({ title: e.target.value })}
            aria-label="Canvas title"
            className="type-ui min-w-[72px] flex-1 truncate rounded-full border border-transparent bg-transparent px-2 py-1 font-semibold text-[var(--md-on-surface)] focus:border-[var(--accent-border)] focus:bg-[var(--md-surface-low)] focus:outline-none"
          />
          <span
            className={`type-meta hidden shrink-0 text-[var(--md-on-surface-var)] ${
              expanded ? 'sm:inline' : 'xl:inline'
            } ${doc.kind === 'code' ? 'font-md-mono' : ''}`}
          >
            {doc.kind === 'code' ? (doc.language || 'code') : 'Document'}
            {isStreaming ? ' · Writing…' : isEdited ? ' · Edited' : ''}
          </span>
        </div>

        {/* View Toggle & Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {doc.kind === 'document' && (
            <div className="apple-glass-subtle inline-flex rounded-full p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDocView('preview')}
                className={`apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 font-medium sm:px-2.5 ${
                  docView === 'preview'
                    ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                    : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                <span className={expanded ? 'inline' : 'hidden sm:inline'}>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setDocView('edit')}
                className={`apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 font-medium sm:px-2.5 ${
                  docView === 'edit'
                    ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                    : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                <span className={expanded ? 'inline' : 'hidden sm:inline'}>Edit</span>
              </button>
            </div>
          )}

          {canPreviewCode && (
            <div className="apple-glass-subtle inline-flex rounded-full p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCodeView('code')}
                className={`apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 font-medium sm:px-2.5 ${
                  activeCodeView === 'code'
                    ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                    : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Code2 className="h-3 w-3" aria-hidden="true" />
                <span className={expanded ? 'inline' : 'hidden sm:inline'}>Code</span>
              </button>
              <button
                type="button"
                onClick={() => setCodeView('preview')}
                className={`apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 font-medium sm:px-2.5 ${
                  activeCodeView === 'preview'
                    ? 'apple-pill-active font-semibold text-[var(--md-primary)]'
                    : 'm3-state-layer text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                <span className={expanded ? 'inline' : 'hidden sm:inline'}>Preview</span>
              </button>
            </div>
          )}

          {isEdited && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Restore generated draft"
              title="Restore original"
              className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] sm:h-8 sm:w-8"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy canvas content"
            title="Copy"
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] sm:h-8 sm:w-8"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--md-success)]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download canvas file"
            title="Download"
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] sm:h-8 sm:w-8"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={expanded ? 'Restore canvas split view' : 'Expand canvas to full workspace'}
            title={expanded ? 'Restore split view' : 'Expand Canvas'}
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] sm:h-8 sm:w-8"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close canvas"
            title="Close"
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)] sm:h-8 sm:w-8"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Canvas Body */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {doc.kind === 'code' ? (
          activeCodeView === 'preview' && canPreviewCode ? (
            <div className="h-full w-full bg-white">
              <iframe
                title={doc.title}
                sandbox=""
                srcDoc={previewSrcDoc}
                className="block h-full w-full border-0"
              />
            </div>
          ) : (
            <div className="flex h-full min-h-0 bg-[var(--md-surface-lowest)]">
              {/* Line Numbers Gutter */}
              <div
                ref={gutterRef}
                aria-hidden="true"
                className="font-md-mono select-none overflow-hidden border-r border-[var(--md-outline-var)] bg-[var(--md-surface-low)] py-4 pl-3.5 pr-3 text-right text-[12px] leading-[1.65] text-[var(--md-outline)] tabular-nums"
              >
                {Array.from({ length: lineCount }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              {/* Code Editor */}
              <textarea
                value={doc.content}
                onChange={(e) => onChange({ content: e.target.value })}
                onKeyDown={handleCodeKeyDown}
                onScroll={(e) => {
                  if (gutterRef.current) {
                    gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="// Start coding here..."
                aria-label="Code editor"
                className="md-scroll font-md-mono h-full min-w-0 flex-1 resize-none overflow-auto bg-transparent px-4 py-4 text-[13px] leading-[1.65] text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none whitespace-pre"
              />
            </div>
          )
        ) : docView === 'edit' ? (
          <div className="h-full bg-[var(--md-surface-lowest)]">
            <textarea
              value={doc.content}
              onChange={(e) => onChange({ content: e.target.value })}
              placeholder="Start writing here..."
              aria-label="Document editor"
              className="md-scroll mx-auto block h-full w-full max-w-prose resize-none overflow-y-auto bg-transparent px-7 py-6 text-[14.5px] leading-7 text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
            />
          </div>
        ) : (
          <div className="md-scroll h-full overflow-y-auto bg-[var(--md-surface-lowest)] px-7 py-6">
            {doc.content.trim() ? (
              <div className="mx-auto max-w-prose text-[14.5px] leading-7 text-[var(--md-on-surface)]">
                <MessageContent content={doc.content} isStreaming={isStreaming} />
              </div>
            ) : (
              <div className="font-md-mono flex h-full items-center justify-center text-sm text-[var(--md-on-surface-var)]">
                {isStreaming ? 'Drafting in Canvas…' : 'Switch to Edit to start writing.'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Status Strip */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-t border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-4 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
        <div className="font-md-mono flex items-center gap-2">
          {doc.kind === 'code' ? (
            <>
              <span>{lineCount} {lineCount === 1 ? 'line' : 'lines'}</span>
              <span aria-hidden="true">·</span>
              <span>{doc.content.length} chars</span>
            </>
          ) : (
            <>
              <span>{wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
              <span aria-hidden="true">·</span>
              <span>{doc.content.length} chars</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            doc.kind === 'code'
              ? onChange({ kind: 'document' })
              : onChange({ kind: 'code', language: doc.language || 'text' })
          }
          className="apple-pill-active apple-pill-btn rounded-full px-3 py-1 font-medium text-[var(--md-on-surface)] hover:text-[var(--md-primary)]"
        >
          {doc.kind === 'code' ? 'Switch to Doc' : 'Switch to Code'}
        </button>
      </div>
    </section>
  );
};
