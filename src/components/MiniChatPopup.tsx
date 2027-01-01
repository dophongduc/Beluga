import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  MessageSquare,
  Minimize2,
  Square,
} from 'lucide-react';
import { ChatMessage } from '../types/terminal';
import { MessageContent } from './MessageContent';
import { PixelWhale } from './PixelWhale';

export interface MiniSlashCommandItem {
  cmd: string;
  desc: string;
}

interface MiniChatPopupProps {
  open: boolean;
  onToggleOpen: () => void;
  onRestoreSplit: () => void;
  messages: ChatMessage[];
  isGenerating: boolean;
  activeModelId: string | null;
  onSend: (text: string) => void;
  onStop: () => void;
  slashCommands?: MiniSlashCommandItem[];
}

export const MiniChatPopup: React.FC<MiniChatPopupProps> = memo(function MiniChatPopup({
  open,
  onToggleOpen,
  onRestoreSplit,
  messages,
  isGenerating,
  activeModelId,
  onSend,
  onStop,
  slashCommands = [],
}) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [open, messages.length, messages[messages.length - 1]?.content]);

  const matchingCommands = useMemo(() => {
    if (!draft.startsWith('/') || draft.includes(' ')) return [];
    const q = draft.toLowerCase();
    return slashCommands.filter((c) => c.cmd.startsWith(q)).slice(0, 4);
  }, [draft, slashCommands]);

  const handleSubmit = () => {
    const clean = draft.trim();
    if (!clean || isGenerating) return;
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSend(clean);
  };

  if (!open) {
    return (
      <div className="pointer-events-auto absolute right-4 bottom-4 z-30">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Open mini AI chat"
          title="Open mini chat"
          className="apple-glass m3-lift apple-pill-btn flex h-11 items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--md-surface-container)] px-4 text-xs font-semibold text-[var(--md-on-surface)] shadow-[var(--md-shadow-2)] hover:border-[var(--md-primary)]"
        >
          {isGenerating ? (
            <PixelWhale size={22} animated={false} />
          ) : (
            <MessageSquare className="h-4 w-4 text-[var(--md-primary)]" aria-hidden="true" />
          )}
          <span>Mini Chat</span>
          {isGenerating && (
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--md-primary)]" />
          )}
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Mini AI chat popup"
      className="pointer-events-auto absolute right-4 bottom-4 z-30 flex h-[430px] max-h-[calc(100%-1.75rem)] w-[336px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-[26px] border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] shadow-[var(--md-shadow-2)] sm:w-[396px]"
    >
      {/* Popup Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="m3-nav-active flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-[var(--md-on-surface)]">
                Mini Chat
              </span>
              {isGenerating && (
                <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--md-primary)]" />
              )}
            </div>
            <p className="truncate text-[10.5px] text-[var(--md-on-surface-var)]">
              {activeModelId ?? 'Select a model or use /commands'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onRestoreSplit}
            aria-label="Exit full Canvas to split view"
            title="Restore split view"
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)]"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Minimize mini chat"
            title="Minimize"
            className="apple-pill-btn flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)] hover:text-[var(--md-on-surface)]"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Messages */}
      <div
        ref={listRef}
        className="md-scroll flex-1 space-y-2.5 overflow-y-auto px-3 py-3 text-[13px]"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <PixelWhale size={52} animated={false} />
            <p className="mt-2 text-xs font-medium text-[var(--md-on-surface)]">
              Chat alongside your full Canvas
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--md-on-surface-var)]">
              Ask Beluga to draft, refactor, or explain while you work.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isLastAssistantGenerating =
              isGenerating && idx === messages.length - 1 && msg.role === 'assistant';

            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className={`rounded-2xl border px-3 py-2 text-[11.5px] leading-relaxed whitespace-pre-wrap ${
                    msg.error
                      ? 'border-[var(--md-error)]/30 bg-[var(--md-error-container)]/50 text-[var(--md-on-error-container)]'
                      : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] text-[var(--md-on-surface-var)]'
                  }`}
                >
                  {msg.content}
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap text-[var(--md-on-surface)]">
                    {msg.content}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className="rounded-2xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[var(--md-on-surface)]"
              >
                {msg.content ? (
                  <MessageContent
                    content={msg.content}
                    isStreaming={isLastAssistantGenerating}
                  />
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[var(--md-on-surface-var)]">
                    <PixelWhale size={32} animated={isGenerating} />
                    <span>Thinking...</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Compact Composer */}
      <div className="shrink-0 border-t border-[var(--md-border-subtle)] bg-[var(--md-surface-low)] p-2.5">
        {matchingCommands.length > 0 && (
          <div className="mb-2 overflow-hidden rounded-xl border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] p-1">
            {matchingCommands.map((item) => (
              <button
                key={item.cmd}
                type="button"
                onClick={() => {
                  setDraft(`${item.cmd} `);
                  textareaRef.current?.focus();
                }}
                className="apple-pill-btn flex h-7 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[11px] hover:bg-[var(--md-state-hover)]"
              >
                <span className="font-md-mono w-16 shrink-0 font-semibold text-[var(--md-primary)]">
                  {item.cmd}
                </span>
                <span className="truncate text-[var(--md-on-surface-var)]">{item.desc}</span>
              </button>
            ))}
          </div>
        )}

        <div className="accent-focus-ring flex items-end gap-2 rounded-[20px] border border-[var(--md-border-subtle)] bg-[var(--md-surface-container)] px-3 py-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(96, e.target.scrollHeight)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              activeModelId ? 'Ask AI from Canvas...' : 'Type a prompt or /help...'
            }
            className="max-h-24 min-h-[26px] flex-1 resize-none bg-transparent py-0.5 text-[12.5px] leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none"
          />
          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generation"
              className="apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--md-error)]/40 bg-[var(--md-error-container)] text-[var(--md-on-error-container)]"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={handleSubmit}
              aria-label="Send message from mini chat"
              className="apple-pill-btn apple-pill-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
});
