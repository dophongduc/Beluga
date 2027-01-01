import React, { useEffect, useRef, useState } from 'react';
import {
  Code2,
  FileText,
  Folder,
  Image as ImageIcon,
  Plus,
  X,
} from 'lucide-react';
import { ChatAttachment } from '../types/terminal';
import { formatFileSize, isSafeImageDataUrl } from '../lib/attachments';

interface AttachmentButtonProps {
  disabled?: boolean;
  onPickImage: () => void;
  onPickFile: () => void;
  onPickFolder: () => void;
  onOpenSnippet: () => void;
}

export const AttachmentButton: React.FC<AttachmentButtonProps> = ({
  disabled,
  onPickImage,
  onPickFile,
  onPickFolder,
  onOpenSnippet,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const items = [
    {
      label: 'Image',
      sub: 'PNG, JPG, WebP or screenshot',
      icon: ImageIcon,
      onClick: onPickImage,
    },
    {
      label: 'File',
      sub: 'Code, text, Markdown, JSON, CSV',
      icon: FileText,
      onClick: onPickFile,
    },
    {
      label: 'Folder',
      sub: 'File tree + readable source files',
      icon: Folder,
      onClick: onPickFolder,
    },
    {
      label: 'Note / snippet',
      sub: 'Paste text or code directly',
      icon: Code2,
      onClick: onOpenSnippet,
    },
  ];

  return (
    <div ref={wrapRef} className="relative shrink-0">
      {open && (
        <div
          role="menu"
          aria-label="Add attachment"
          className="apple-glass absolute bottom-12 left-0 z-40 w-64 space-y-1 rounded-2xl p-2 shadow-xl"
        >
          <div className="type-eyebrow px-2.5 pb-1 pt-1 text-[var(--md-on-surface-var)]">
            Attach to prompt
          </div>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className="apple-pill-btn flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--md-hover-tint)]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-semibold text-[var(--md-on-surface)]">
                    {item.label}
                  </span>
                  <span className="block truncate text-[11px] text-[var(--md-on-surface-var)]">
                    {item.sub}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        disabled={disabled}
        aria-label="Attach image, file, or folder"
        aria-expanded={open}
        aria-haspopup="menu"
        title="Attach image, file, or folder"
        onClick={() => setOpen((v) => !v)}
        className={`apple-pill-btn flex h-9 w-9 items-center justify-center rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface-high)] text-[var(--md-on-surface-var)] hover:border-[var(--md-primary)] hover:text-[var(--md-on-surface)] disabled:opacity-35 ${
          open ? 'm3-nav-active' : ''
        }`}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

interface AttachmentTrayProps {
  attachments: ChatAttachment[];
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

export const AttachmentTray: React.FC<AttachmentTrayProps> = ({
  attachments,
  onRemove,
  onClearAll,
}) => {
  if (attachments.length === 0) return null;

  return (
    <div className="md-scroll flex items-center gap-2 overflow-x-auto pb-0.5">
      {attachments.map((att) => {
        if (att.kind === 'image' && isSafeImageDataUrl(att.dataUrl)) {
          return (
            <div
              key={att.id}
              className="m3-tonal-card group relative flex h-14 shrink-0 items-center gap-2.5 rounded-2xl p-1.5 pr-3"
            >
              <img
                src={att.dataUrl}
                alt={att.name}
                className="h-11 w-11 rounded-xl border border-[var(--md-border-subtle)] object-cover"
              />
              <div className="min-w-0 max-w-[120px]">
                <div className="truncate text-xs font-medium text-[var(--md-on-surface)]">
                  {att.name}
                </div>
                <div className="font-md-mono text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                  {formatFileSize(att.size)}
                </div>
              </div>
              <button
                type="button"
                aria-label={`Remove ${att.name}`}
                onClick={() => onRemove(att.id)}
                className="apple-pill-active apple-pill-btn absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[var(--md-on-surface)] hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        }

        const Icon =
          att.kind === 'folder' ? Folder : att.kind === 'snippet' ? Code2 : FileText;

        return (
          <div
            key={att.id}
            className="m3-tonal-card relative flex h-14 shrink-0 items-center gap-2.5 rounded-2xl px-2.5 pr-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--md-primary-container)] text-[var(--md-primary)]">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 max-w-[140px]">
              <div className="truncate text-xs font-medium text-[var(--md-on-surface)]">
                {att.name}
              </div>
              <div className="font-md-mono text-[11px] text-[var(--md-on-surface-var)] tabular-nums">
                {att.kind === 'folder'
                  ? `${att.fileCount ?? 0} files · ${formatFileSize(att.size)}`
                  : formatFileSize(att.size)}
              </div>
            </div>
            <button
              type="button"
              aria-label={`Remove ${att.name}`}
              onClick={() => onRemove(att.id)}
              className="apple-pill-btn ml-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:bg-[var(--md-error-container)] hover:text-[var(--md-on-error-container)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}

      {attachments.length > 1 && (
        <button
          type="button"
          onClick={onClearAll}
          className="apple-glass-subtle apple-pill-btn shrink-0 rounded-full px-3.5 py-2 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-error)]"
        >
          Clear all
        </button>
      )}
    </div>
  );
};

interface MessageAttachmentsProps {
  attachments: ChatAttachment[];
}

export const MessageAttachments: React.FC<MessageAttachmentsProps> = ({ attachments }) => {
  const [lightbox, setLightbox] = useState<ChatAttachment | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  if (!attachments.length) return null;

  const images = attachments.filter((a) => a.kind === 'image' && isSafeImageDataUrl(a.dataUrl));
  const docs = attachments.filter((a) => a.kind !== 'image' || !isSafeImageDataUrl(a.dataUrl));

  return (
    <div className="mb-2 space-y-2">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2 justify-end">
          {images.map((img) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setLightbox(img)}
              className="overflow-hidden rounded-2xl border border-[var(--md-border-subtle)] transition-opacity hover:opacity-90"
              aria-label={`Preview ${img.name}`}
            >
              <img
                src={img.dataUrl}
                alt={img.name}
                className="max-h-44 max-w-[220px] object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {docs.length > 0 && (
        <div className="flex flex-wrap gap-1.5 justify-end">
          {docs.map((doc) => {
            const Icon =
              doc.kind === 'folder' ? Folder : doc.kind === 'snippet' ? Code2 : FileText;
            return (
              <span
                key={doc.id}
                className="apple-glass-subtle inline-flex max-w-[220px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--md-on-surface)]"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--md-on-surface-var)]" aria-hidden="true" />
                <span className="truncate">{doc.name}</span>
                {doc.kind === 'folder' && doc.fileCount !== undefined && (
                  <span className="font-md-mono text-[var(--md-on-surface-var)] tabular-nums">({doc.fileCount})</span>
                )}
              </span>
            );
          })}
        </div>
      )}

      {lightbox && isSafeImageDataUrl(lightbox.dataUrl) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${lightbox.name}`}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[88vh] max-w-[92vw] space-y-3 text-center"
          >
            <img
              src={lightbox.dataUrl}
              alt={lightbox.name}
              className="max-h-[80vh] max-w-full rounded-2xl border border-[var(--md-border-subtle)] object-contain shadow-2xl"
            />
            <div className="inline-flex items-center gap-3 rounded-full border border-[var(--md-border-subtle)] bg-[var(--md-surface)] px-4 py-1.5 text-xs text-[var(--md-on-surface)]">
              <span className="max-w-[240px] truncate font-medium">{lightbox.name}</span>
              <span className="font-md-mono opacity-70 tabular-nums">{formatFileSize(lightbox.size)}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close image preview"
                className="rounded-full bg-[var(--md-surface-high)] p-1 hover:bg-[var(--md-hover-tint)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SnippetModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (title: string, body: string) => void;
}

export const SnippetModal: React.FC<SnippetModalProps> = ({ open, onClose, onAdd }) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
      setBody('');
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add note or code snippet"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="apple-glass w-full max-w-lg rounded-3xl p-6 space-y-4 text-[var(--md-on-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--md-border-subtle)] pb-3">
          <div>
            <h3 className="type-title text-[var(--md-on-surface)]">Attach note or snippet</h3>
            <p className="mt-0.5 text-xs text-[var(--md-on-surface-var)]">
              Paste code, logs, or reference text to send with your message.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snippet modal"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g. main.ts or Meeting notes)"
          className="apple-glass-subtle w-full rounded-2xl px-4 py-2.5 text-[13px] text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
        />

        <textarea
          rows={7}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Paste text or code here..."
          className="apple-glass-subtle font-md-mono w-full resize-y rounded-2xl px-4 py-3 text-xs leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
        />

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="apple-glass-subtle apple-pill-btn h-9 rounded-full px-4 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!body.trim()}
            onClick={() => {
              if (!body.trim()) return;
              onAdd(title, body);
              onClose();
            }}
            className="apple-pill-btn apple-pill-primary h-9 rounded-full px-5 text-xs font-semibold disabled:opacity-40"
          >
            Attach
          </button>
        </div>
      </div>
    </div>
  );
};
