import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="apple-glass-subtle apple-pill-btn flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)]"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="apple-glass-subtle apple-pill-btn flex h-8 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full px-3 text-xs font-medium text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-primary)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="apple-glass w-full max-w-sm rounded-3xl p-6 text-[var(--md-on-surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-4 border-b border-[var(--md-border-subtle)] pb-3">
                <h3 id="ios-install-title" className="type-title text-[var(--md-on-surface)]">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="apple-glass-subtle apple-pill-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-var)] hover:text-[var(--md-on-surface)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-[12.5px] leading-relaxed text-[var(--md-on-surface-var)]">
                <li>1. Tap the Share button in Safari.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>3. Launch Beluga offline anytime without WiFi.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="apple-pill-btn apple-pill-primary mt-6 h-10 w-full rounded-full text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
