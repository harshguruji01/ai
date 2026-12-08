'use client';

import React, { useState, useMemo } from 'react';
import { X, Monitor, Tablet, Smartphone, Download, Copy, Check, Code2 } from 'lucide-react';

function buildSandboxDocument(code, language = 'html') {
  const lang = String(language || 'html').toLowerCase();
  if (lang === 'svg' || code.trim().startsWith('<svg')) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;color:#f8fafc;font-family:system-ui,sans-serif;}</style></head><body>${code}</body></html>`;
  }
  if (lang === 'javascript' || lang === 'js') {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:16px;background:#0f172a;color:#e2e8f0;font-family:monospace;}</style></head><body><div id="app"></div><script>try{${code}}catch(e){document.body.innerHTML='<pre style="color:#f87171">'+e.message+'</pre>';}</script></body></html>`;
  }
  if (code.includes('<html') || code.includes('<!DOCTYPE')) {
    return code;
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;}</style></head><body>${code}</body></html>`;
}

export default function LiveCanvas({ artifact, onClose }) {
  const [viewport, setViewport] = useState('desktop');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(
    () => (artifact ? buildSandboxDocument(artifact.code, artifact.language) : ''),
    [artifact]
  );

  if (!artifact) return null;

  const widthClass =
    viewport === 'mobile'
      ? 'w-[375px] max-w-full'
      : viewport === 'tablet'
      ? 'w-[768px] max-w-full'
      : 'w-full';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([srcDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guruai-preview-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Live Preview Canvas"
      className="fixed inset-0 z-40 flex flex-col bg-[var(--bg-primary)] lg:static lg:z-auto lg:w-[48%] lg:min-w-[420px] lg:border-l lg:border-[var(--border-color)]"
    >
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-secondary)] px-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            Live Preview ({artifact.language || 'html'})
          </span>
        </div>

        <div className="flex items-center gap-1">
          <div className="hidden sm:flex items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-0.5">
            {[
              { id: 'desktop', icon: Monitor, label: 'Desktop' },
              { id: 'tablet', icon: Tablet, label: 'Tablet' },
              { id: 'mobile', icon: Smartphone, label: 'Mobile' },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewport(v.id)}
                  title={v.label}
                  className={`rounded-md p-1.5 transition-colors ${
                    viewport === v.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowCode((s) => !s)}
            title="Toggle source"
            className={`rounded-lg p-2 text-xs transition-colors ${
              showCode
                ? 'bg-indigo-600/20 text-indigo-400'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Code2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy code"
            className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            title="Download HTML"
            className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Download className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto bg-[var(--bg-secondary)]/50 p-3 flex justify-center">
        {showCode ? (
          <pre className="w-full h-full overflow-auto rounded-xl border border-[var(--border-color)] bg-[#0b0e14] p-4 font-mono text-xs text-slate-200">
            <code>{artifact.code}</code>
          </pre>
        ) : (
          <iframe
            title="GuruAI Sandboxed Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className={`h-full min-h-[360px] rounded-xl border border-[var(--border-color)] bg-white shadow-sm transition-all duration-200 ${widthClass}`}
          />
        )}
      </div>
    </section>
  );
}
