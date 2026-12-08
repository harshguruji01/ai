'use client';

import React, { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  RefreshCw,
  AlertCircle,
  Maximize2,
  Brain,
  ChevronDown,
  ChevronUp,
  Play,
  FileText,
} from 'lucide-react';
import GuruLogo from '@/components/GuruLogo';
import CodeBlock from '@/components/CodeBlock';

function extractThinking(rawContent = '', explicitReasoning = null) {
  if (explicitReasoning) {
    return { reasoning: explicitReasoning, content: rawContent || '' };
  }
  if (!rawContent) return { reasoning: null, content: '' };

  const match = rawContent.match(/^<think>([\s\S]*?)<\/think>\s*([\s\S]*)$/);
  if (match) {
    return { reasoning: match[1].trim(), content: match[2] };
  }

  if (rawContent.startsWith('<think>')) {
    return { reasoning: rawContent.slice(7).trim(), content: '' };
  }

  return { reasoning: null, content: rawContent };
}

function ThinkingSection({ reasoning, isStreaming = false }) {
  const [isExpanded, setIsExpanded] = useState(isStreaming);
  if (!reasoning) return null;

  return (
    <div className="mb-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between px-3 py-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition select-none"
      >
        <div className="flex items-center gap-2">
          <Brain className={`w-3.5 h-3.5 text-indigo-400 ${isStreaming ? 'animate-pulse' : ''}`} />
          <span className="font-medium">
            {isStreaming ? 'Thinking...' : 'Thought process'}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[var(--text-muted)]">
          <span className="text-[11px]">{isExpanded ? 'Hide' : 'Show'}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </button>

      {isExpanded && (
        <div className="px-3 pb-3 pt-2 border-t border-[var(--border-color)] font-mono text-[11px] text-[var(--text-muted)] leading-relaxed max-h-60 overflow-y-auto whitespace-pre-wrap select-text">
          {reasoning}
        </div>
      )}
    </div>
  );
}

function parseMarkdownSegments(text = '') {
  if (!text) return [];
  const segments = [];
  const codeBlockRegex = /```([\w-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'code',
      language: match[1] || 'text',
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return segments;
}

function renderInlineFormatting(line) {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={i}
          className="rounded-md bg-[var(--bg-surface)] border border-[var(--border-color)] px-1.5 py-0.5 font-mono text-[0.875em] text-indigo-400"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-400 underline underline-offset-2 hover:text-indigo-300"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return part;
  });
}

function FormattedText({ text }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-[15px] leading-[1.7] text-[var(--text-primary)] break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={idx} className="pt-2 text-base font-semibold text-[var(--text-primary)]">
              {renderInlineFormatting(trimmed.slice(4))}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2 key={idx} className="pt-2 text-lg font-semibold text-[var(--text-primary)]">
              {renderInlineFormatting(trimmed.slice(3))}
            </h2>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h1 key={idx} className="pt-2 text-xl font-bold text-[var(--text-primary)]">
              {renderInlineFormatting(trimmed.slice(2))}
            </h1>
          );
        }
        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-muted)]" />
              <span className="flex-1">{renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-medium text-[var(--text-secondary)]">
                {numMatch?.[1]}
              </span>
              <span className="flex-1">{renderInlineFormatting(numMatch?.[2] || trimmed)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

const PREVIEWABLE_LANGS = new Set(['html', 'htm', 'svg', 'xml']);

export default function MessageBubble({
  message,
  isStreaming = false,
  onImageClick,
  onRegenerate,
  onPreviewCode,
}) {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === 'user';
  const isError = message.status === 'error';
  const isImage = message.message_type === 'image' || Boolean(message.image_url);

  const { reasoning, content } = isUser
    ? { reasoning: null, content: message.content }
    : extractThinking(message.content, message.reasoning);

  const segments = isUser ? [] : parseMarkdownSegments(content);

  const handleCopy = async () => {
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExportMd = () => {
    const blob = new Blob([content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guruai-response-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isUser) {
    return (
      <div className="flex w-full justify-end">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-md border border-[var(--bubble-border)] bg-[var(--bubble-user)] px-4 py-2.5 text-[15px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap break-words">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="group flex w-full items-start gap-3 sm:gap-4">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)]">
        <GuruLogo size={18} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {reasoning && <ThinkingSection reasoning={reasoning} isStreaming={isStreaming} />}

        {isError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{content || 'Something went wrong. Please try again.'}</span>
          </div>
        ) : isImage && message.image_url ? (
          <div className="space-y-2">
            <div className="relative inline-block overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
              <img
                src={message.image_url}
                alt={content || 'Generated image'}
                onClick={() => onImageClick?.(message.image_url, content)}
                className="max-h-[420px] w-auto cursor-zoom-in object-contain"
              />
              <button
                type="button"
                onClick={() => onImageClick?.(message.image_url, content)}
                aria-label="Expand image"
                className="absolute right-2.5 top-2.5 rounded-lg bg-black/60 p-2 text-white hover:bg-black/80"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
            {content && <p className="text-xs text-[var(--text-muted)]">{content}</p>}
          </div>
        ) : (
          <div className="space-y-3">
            {segments.map((seg, i) =>
              seg.type === 'code' ? (
                <div key={i} className="space-y-1.5">
                  <CodeBlock code={seg.content} language={seg.language} />
                  {onPreviewCode && PREVIEWABLE_LANGS.has(seg.language.toLowerCase()) && (
                    <button
                      type="button"
                      onClick={() => onPreviewCode({ code: seg.content, language: seg.language })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-400 hover:bg-indigo-500/20 transition-colors"
                    >
                      <Play className="h-3 w-3" />
                      Preview in Canvas
                    </button>
                  )}
                </div>
              ) : (
                <FormattedText key={i} text={seg.content} />
              )
            )}
            {isStreaming && !content && !reasoning && (
              <span className="inline-block h-4 w-2 animate-pulse rounded-sm bg-indigo-400" />
            )}
          </div>
        )}

        {/* Action Bar */}
        {!isStreaming && content && !isError && (
          <div className="flex flex-wrap items-center gap-1 pt-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleCopy}
              title="Copy response"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMd}
              title="Download Markdown"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Export .md</span>
            </button>

            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                title="Regenerate response"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
