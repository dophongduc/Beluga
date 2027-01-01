import React, { useState } from 'react';
import { Check, Download, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Conversation } from '../types/terminal';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onAutoSummarize: (id: string) => void;
  onCreateNew: () => void;
  onDelete: (id: string) => void;
  onExport: (format: 'md' | 'txt' | 'json') => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  onClose,
  conversations,
  activeId,
  onSelect,
  onRename,
  onAutoSummarize,
  onCreateNew,
  onDelete,
  onExport,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  if (!open) return null;

  const beginRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRename(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Saved Chats"
        className="glass-layer-3 flex h-full w-full max-w-md flex-col overflow-hidden rounded-l-3xl text-[var(--md-on-surface)]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--md-border-subtle)] px-5">
          <h2 className="type-title text-[var(--md-on-surface)]">
            History
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-3 pt-4">
          <button
            type="button"
            onClick={() => {
              onCreateNew();
              onClose();
            }}
            className="apple-pill-btn apple-pill-primary type-ui flex h-10 w-full items-center justify-center gap-2 rounded-full font-semibold"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New chat
          </button>
        </div>

        <div className="md-scroll flex-1 space-y-2 overflow-y-auto px-5 pb-4">
          {conversations.length === 0 ? (
            <div className="m3-tonal-card type-meta rounded-2xl p-5 text-center leading-relaxed text-[var(--md-on-surface-var)]">
              No saved chats yet. Your conversations appear here after you send a message.
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeId;
              const isEditing = editingId === conv.id;
              const userCount = conv.messages.filter((m) => m.role === 'user').length;
              return (
                <div
                  key={conv.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 transition-colors ${
                    isActive
                      ? 'm3-nav-active'
                      : 'm3-tonal-card m3-state-layer'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={draftTitle}
                        autoFocus
                        maxLength={80}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitRename(conv.id);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setEditingId(null);
                          }
                        }}
                        aria-label="Rename chat"
                        className="min-w-0 flex-1 rounded-full border border-[var(--accent-border-strong)] bg-[var(--md-surface-low)] px-3 py-1 text-[13px] text-[var(--md-on-surface)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(conv.id)}
                        aria-label="Save chat name"
                        title="Save name"
                        className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        title="Cancel"
                        className="apple-pill-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-surface-high)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(conv.id);
                          onClose();
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          beginRename(conv);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="type-ui truncate font-medium">{conv.title}</div>
                        <div className="font-md-mono mt-0.5 text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                          {userCount} {userCount === 1 ? 'prompt' : 'prompts'} ·{' '}
                          {new Date(conv.updatedAt).toLocaleDateString()}
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onAutoSummarize(conv.id)}
                          aria-label={`Auto-summarize name for ${conv.title}`}
                          title="Auto-summarize name"
                          className="apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-primary)]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => beginRename(conv)}
                          aria-label={`Rename ${conv.title}`}
                          title="Rename chat"
                          className="apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-state-hover)] hover:text-[var(--md-on-surface)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(conv.id)}
                          aria-label={`Delete ${conv.title}`}
                          title="Delete chat"
                          className="apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="shrink-0 space-y-2.5 border-t border-[var(--md-border-subtle)] bg-[var(--md-surface-low)]/60 px-5 py-4">
          <div className="type-eyebrow px-0.5 text-[var(--md-on-surface-var)]">
            Export active chat
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['md', 'txt', 'json'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={!activeId}
                onClick={() => onExport(fmt)}
                className="apple-glass-subtle apple-pill-btn font-md-mono flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                .{fmt}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
