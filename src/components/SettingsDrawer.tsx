import React from 'react';
import { Laptop, RotateCcw, Sparkles, X } from 'lucide-react';
import { AppSettings } from '../types/terminal';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onResetDefaults: () => void;
  onOpenOfflineSetup?: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onUpdate,
  onResetDefaults,
  onOpenOfflineSetup,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Appearance and Assistant Settings"
        className="glass-layer-3 flex h-full w-full max-w-md flex-col overflow-hidden rounded-l-3xl text-[var(--md-on-surface)]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--md-border-subtle)] px-5">
          <h2 className="type-title text-[var(--md-on-surface)]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="apple-glass-subtle apple-pill-btn flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="md-scroll flex-1 space-y-6 overflow-y-auto p-5">
          {/* Active Coral Dark Theme */}
          <section className="space-y-2.5">
            <h3 className="type-eyebrow px-0.5 text-[var(--md-on-surface-var)]">
              Appearance
            </h3>
            <div className="m3-tonal-card flex items-center justify-between gap-3 rounded-2xl p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[#141010]"
                  aria-hidden="true"
                >
                  <span className="h-4 w-4 rounded-full bg-[#FF8A7A]" />
                </div>
                <div className="min-w-0">
                  <div className="type-ui font-semibold text-[var(--md-on-surface)]">
                    Coral Dark
                  </div>
                  <div className="type-meta truncate text-[var(--md-on-surface-var)]">
                    Material 3 tonal dark surfaces
                  </div>
                </div>
              </div>
              <span className="m3-nav-active inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Active
              </span>
            </div>
          </section>

          {/* Typography & Sound */}
          <section className="space-y-2.5">
            <h3 className="type-eyebrow px-0.5 text-[var(--md-on-surface-var)]">
              Reading &amp; feedback
            </h3>

            <label className="m3-tonal-card block space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--md-on-surface)]">Text size</span>
                <span className="apple-pill-active font-md-mono rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[var(--md-primary)] tabular-nums">
                  {settings.fontSize}px
                </span>
              </div>
              <input
                type="range"
                min={13}
                max={18}
                step={1}
                value={settings.fontSize}
                onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                className="w-full accent-[var(--md-primary)]"
              />
            </label>

            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEnabled}
              onClick={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
              className="m3-tonal-card apple-pill-btn flex w-full items-center justify-between gap-4 rounded-2xl p-4 text-left"
            >
              <div className="min-w-0">
                <div className="type-ui font-semibold text-[var(--md-on-surface)]">
                  Subtle audio cues
                </div>
                <div className="type-meta truncate text-[var(--md-on-surface-var)]">
                  Soft click sounds while typing &amp; loading
                </div>
              </div>
              <span
                className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  settings.soundEnabled ? 'bg-[var(--md-primary)]' : 'bg-[var(--md-surface-highest)]'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
                    settings.soundEnabled ? 'translate-x-4 bg-[var(--md-on-primary)]' : 'translate-x-0 bg-[var(--md-on-surface-var)]'
                  }`}
                />
              </span>
            </button>
          </section>

          {/* Model Controls */}
          <section className="space-y-2.5">
            <h3 className="type-eyebrow px-0.5 text-[var(--md-on-surface-var)]">
              Assistant behavior
            </h3>

            <label className="m3-tonal-card block space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--md-on-surface)]">Temperature</span>
                <span className="apple-pill-active font-md-mono rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[var(--md-primary)] tabular-nums">
                  {settings.temperature.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.4}
                step={0.05}
                value={settings.temperature}
                onChange={(e) => onUpdate({ temperature: Number(e.target.value) })}
                className="w-full accent-[var(--md-primary)]"
              />
              <p className="text-[11px] text-[var(--md-on-surface-var)]">
                Math Solver automatically caps temperature at 0.25.
              </p>
            </label>

            <label className="block space-y-2">
              <span className="px-0.5 text-[12px] font-medium text-[var(--md-on-surface-var)]">
                System prompt
              </span>
              <textarea
                rows={4}
                value={settings.systemPrompt}
                onChange={(e) => onUpdate({ systemPrompt: e.target.value })}
                className="apple-glass-subtle w-full resize-y rounded-2xl px-4 py-3 text-[12.5px] leading-relaxed text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:border-[var(--md-primary)] focus:outline-none"
              />
            </label>
          </section>
        </div>

        <div className="shrink-0 space-y-2 border-t border-[var(--md-border-subtle)] bg-[var(--md-surface-low)]/60 p-4 px-5">
          {onOpenOfflineSetup && (
            <button
              type="button"
              onClick={onOpenOfflineSetup}
              className="m3-nav-active apple-pill-btn type-ui flex h-10 w-full items-center justify-center gap-2 rounded-full px-4 font-semibold"
            >
              <Laptop className="h-4 w-4" aria-hidden="true" />
              Offline &amp; local setup
            </button>
          )}
          <button
            type="button"
            onClick={onResetDefaults}
            className="apple-glass-subtle apple-pill-btn type-ui flex h-10 w-full items-center justify-center gap-2 rounded-full px-4 font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-high)]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset defaults
          </button>
        </div>
      </aside>
    </div>
  );
};
