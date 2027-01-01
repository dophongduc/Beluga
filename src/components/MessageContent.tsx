import React, { memo, useMemo, useState } from 'react';
import katex from 'katex';
import { Check, ChevronDown, ChevronRight, Copy, PanelRightOpen } from 'lucide-react';

interface MessageContentProps {
  content: string;
  isStreaming?: boolean;
  defaultShowThinking?: boolean;
  onOpenInCanvas?: (code: string, lang: string) => void;
}

interface ParsedSection {
  type: 'text' | 'code' | 'think' | 'math-block';
  content: string;
  lang?: string;
  closed?: boolean;
}

function renderLatex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
  } catch {
    return tex;
  }
}

export const MathBlock: React.FC<{ tex: string }> = memo(({ tex }) => {
  const html = useMemo(() => renderLatex(tex, true), [tex]);
  return (
    <div
      className="m3-tonal-card md-scroll md-katex my-3 overflow-x-auto rounded-2xl px-4 py-3 text-[var(--md-on-surface)]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

function splitThinkingAndText(raw: string): ParsedSection[] {
  const sections: ParsedSection[] = [];
  let cursor = 0;

  while (cursor < raw.length) {
    const startIdx = raw.indexOf('<think>', cursor);
    if (startIdx === -1) {
      const rest = raw.slice(cursor);
      if (rest) sections.push({ type: 'text', content: rest });
      break;
    }

    if (startIdx > cursor) {
      sections.push({ type: 'text', content: raw.slice(cursor, startIdx) });
    }

    const endIdx = raw.indexOf('</think>', startIdx + 7);
    if (endIdx === -1) {
      sections.push({
        type: 'think',
        content: raw.slice(startIdx + 7),
        closed: false,
      });
      break;
    }

    sections.push({
      type: 'think',
      content: raw.slice(startIdx + 7, endIdx).trim(),
      closed: true,
    });
    cursor = endIdx + 8;
  }

  return sections;
}

function splitCodeFences(raw: string): ParsedSection[] {
  const result: ParsedSection[] = [];
  const regex = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      result.push({ type: 'text', content: raw.slice(lastIndex, match.index) });
    }
    result.push({
      type: 'code',
      lang: match[1] || 'text',
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    const remaining = raw.slice(lastIndex);
    const openFence = remaining.match(/```([\w+-]*)\n?([\s\S]*)$/);
    if (openFence && openFence.index !== undefined) {
      if (openFence.index > 0) {
        result.push({ type: 'text', content: remaining.slice(0, openFence.index) });
      }
      result.push({
        type: 'code',
        lang: openFence[1] || 'text',
        content: openFence[2],
      });
    } else {
      result.push({ type: 'text', content: remaining });
    }
  }

  return result;
}

function splitDisplayMath(raw: string): ParsedSection[] {
  const result: ParsedSection[] = [];
  const regex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      result.push({ type: 'text', content: raw.slice(lastIndex, match.index) });
    }
    const token = match[0];
    const inner = token.slice(2, -2);
    result.push({ type: 'math-block', content: inner });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    result.push({ type: 'text', content: raw.slice(lastIndex) });
  }
  return result;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-${idx++}`}
          className="font-md-mono rounded-lg border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-1.5 py-0.5 text-[0.86em] text-[var(--md-primary)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      const html = renderLatex(token.slice(2, -2), false);
      parts.push(
        <span
          key={`${keyPrefix}-${idx++}`}
          className="md-katex text-[var(--md-on-surface)]"
          dangerouslySetInnerHTML={{ __html: html }}
        />,
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1);
      if (/^\d+(?:[.,]\d+)?\s+[a-zA-Z]/.test(inner) && !/[\\^_=+\-*/{}]/.test(inner)) {
        parts.push(token);
      } else {
        const html = renderLatex(inner, false);
        parts.push(
          <span
            key={`${keyPrefix}-${idx++}`}
            className="md-katex text-[var(--md-on-surface)]"
            dangerouslySetInnerHTML={{ __html: html }}
          />,
        );
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-${idx++}`} className="font-semibold text-[var(--md-on-surface)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

const CodeBlock: React.FC<{
  code: string;
  lang: string;
  onOpenInCanvas?: (code: string, lang: string) => void;
}> = ({ code, lang, onOpenInCanvas }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="m3-tonal-card my-3.5 overflow-hidden rounded-2xl">
      <div className="flex h-10 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] bg-[var(--md-surface-high)] px-3.5 text-xs text-[var(--md-on-surface-var)]">
        <span className="font-md-mono truncate text-[11px] font-semibold uppercase text-[var(--md-on-surface-var)]">
          {lang || 'text'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenInCanvas && (
            <button
              type="button"
              onClick={() => onOpenInCanvas(code, lang || 'text')}
              className="apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[11px] font-medium text-[var(--md-on-surface-var)] hover:border-[var(--md-border-subtle)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-primary)]"
            >
              <PanelRightOpen className="h-3 w-3" aria-hidden="true" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="apple-pill-btn flex items-center gap-1 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[11px] font-medium text-[var(--md-on-surface-var)] hover:border-[var(--md-border-subtle)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-on-surface)]"
          >
            {copied ? <Check className="h-3 w-3 text-[var(--md-success)]" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre className="md-scroll font-md-mono overflow-x-auto px-4 py-3 text-[0.86em] leading-[1.65] text-[var(--md-on-surface)]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const ThinkBlock: React.FC<{ content: string; closed?: boolean; defaultOpen?: boolean }> = ({
  content,
  closed,
  defaultOpen,
}) => {
  const [expanded, setExpanded] = useState(Boolean(defaultOpen) || !closed);

  React.useEffect(() => {
    if (defaultOpen !== undefined) {
      setExpanded(defaultOpen || !closed);
    }
  }, [defaultOpen, closed]);

  return (
    <div className="apple-glass-subtle my-2.5 overflow-hidden rounded-2xl">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center gap-1.5 px-3.5 py-2 text-left text-xs font-medium text-[var(--md-on-surface-var)] transition-colors hover:text-[var(--md-on-surface)]"
      >
        {expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
        <span>{closed ? 'Thought process' : 'Thinking...'}</span>
      </button>
      {expanded && (
        <div className="border-t border-[var(--md-border-subtle)] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-[var(--md-on-surface-var)]">
          {content}
        </div>
      )}
    </div>
  );
};

export const MessageContent: React.FC<MessageContentProps> = memo(({
  content,
  isStreaming,
  defaultShowThinking,
  onOpenInCanvas,
}) => {
  const thinkingSections = useMemo(() => splitThinkingAndText(content), [content]);

  return (
    <div className="space-y-1.5 leading-relaxed break-words">
      {thinkingSections.map((sec, sIdx) => {
        if (sec.type === 'think') {
          return (
            <ThinkBlock
              key={`think-${sIdx}`}
              content={sec.content}
              closed={sec.closed}
              defaultOpen={defaultShowThinking}
            />
          );
        }

        const codeSplit = splitCodeFences(sec.content);
        return codeSplit.map((block, bIdx) => {
          if (block.type === 'code') {
            return (
              <CodeBlock
                key={`code-${sIdx}-${bIdx}`}
                code={block.content}
                lang={block.lang || 'text'}
                onOpenInCanvas={onOpenInCanvas}
              />
            );
          }

          const mathSplit = splitDisplayMath(block.content);
          return mathSplit.map((chunk, mIdx) => {
            if (chunk.type === 'math-block') {
              return <MathBlock key={`math-${sIdx}-${bIdx}-${mIdx}`} tex={chunk.content} />;
            }

            const lines = chunk.content.split('\n');
            return (
              <div key={`txt-${sIdx}-${bIdx}-${mIdx}`} className="space-y-1.5">
                {lines.map((line, lIdx) => {
                  const key = `l-${sIdx}-${bIdx}-${mIdx}-${lIdx}`;
                  if (!line.trim()) {
                    return <div key={key} className="h-1.5" />;
                  }

                  const heading = line.match(/^(#{1,3})\s+(.*)$/);
                  if (heading) {
                    const level = heading[1].length;
                    const sizeClass =
                      level === 1
                        ? 'text-lg pt-3 pb-0.5'
                        : level === 2
                          ? 'text-base pt-2.5'
                          : 'text-[14.5px] pt-2';
                    return (
                      <div
                        key={key}
                        className={`font-md-display font-semibold tracking-tight text-[var(--md-on-surface)] ${sizeClass}`}
                      >
                        {renderInline(heading[2], key)}
                      </div>
                    );
                  }

                  const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
                  if (bullet) {
                    return (
                      <div key={key} className="flex items-start gap-2.5 pl-1">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--md-primary)]/80" aria-hidden="true" />
                        <span className="min-w-0 flex-1">{renderInline(bullet[2], key)}</span>
                      </div>
                    );
                  }

                  const ordered = line.match(/^(\s*)(\d+[.)])\s+(.*)$/);
                  if (ordered) {
                    return (
                      <div key={key} className="flex items-start gap-2 pl-1">
                        <span className="shrink-0 font-medium text-[var(--md-on-surface-var)] select-none tabular-nums">
                          {ordered[2]}
                        </span>
                        <span className="min-w-0 flex-1">{renderInline(ordered[3], key)}</span>
                      </div>
                    );
                  }

                  return (
                    <p key={key} className="whitespace-pre-wrap">
                      {renderInline(line, key)}
                    </p>
                  );
                })}
              </div>
            );
          });
        });
      })}

      {isStreaming && (
        <span
          className="ml-1.5 inline-block h-2.5 w-2.5 align-middle rounded-full bg-[var(--md-primary)] animate-pulse"
          aria-hidden="true"
        />
      )}
    </div>
  );
});
