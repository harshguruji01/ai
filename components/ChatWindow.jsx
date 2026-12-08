'use client';

import React, { useRef, useEffect, useState } from 'react';
import {
  Menu,
  Code,
  Lightbulb,
  PenTool,
  Search,
  Calendar,
  BookOpen,
  ArrowDown,
  Sun,
  Moon,
  Plus,
  LogIn,
  LayoutDashboard,
} from 'lucide-react';
import GuruLogo from '@/components/GuruLogo';
import MessageBubble from '@/components/MessageBubble';

const WELCOME_CARDS = [
  {
    title: 'Learn Something New',
    subtitle: 'Explain quantum computing in simple Hinglish',
    icon: BookOpen,
    prompt: 'Explain quantum computing in simple words with everyday examples.',
  },
  {
    title: 'Write Code',
    subtitle: 'Build a responsive navbar in React & Tailwind',
    icon: Code,
    prompt: 'Write a clean, responsive React + Tailwind CSS navbar component with mobile drawer.',
  },
  {
    title: 'Solve Problems',
    subtitle: 'Debug errors & optimize algorithms step by step',
    icon: Lightbulb,
    prompt: 'Help me debug and optimize a slow JavaScript async loop step by step.',
  },
  {
    title: 'Create Content',
    subtitle: 'Draft emails, essays, or YouTube scripts',
    icon: PenTool,
    prompt: 'Write a clear, professional email requesting project timeline feedback.',
  },
  {
    title: 'Research Topics',
    subtitle: 'Compare frameworks, tools & career paths',
    icon: Search,
    prompt: 'Compare Next.js App Router vs Vite + React for a SaaS web app in 2026.',
  },
  {
    title: 'Plan Your Day',
    subtitle: 'Organize study schedules & daily goals',
    icon: Calendar,
    prompt: 'Create a focused 4-hour daily study and coding schedule for students.',
  },
];

export default function ChatWindow({
  messages = [],
  streamingContent = '',
  streamingReasoning = '',
  isGenerating = false,
  onOpenSidebar,
  onNewChat,
  onPromptSelect,
  onImageClick,
  onRegenerate,
  onPreviewCode,
  user,
  aiLanguage = 'english',
  onLanguageChange,
  currentTheme = 'dark',
  onQuickThemeToggle,
  onOpenAuth,
}) {
  const scrollRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  useEffect(() => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 160;
      if (isNearBottom || isGenerating) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, [messages, streamingContent, isGenerating]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    setShowScrollBottom(scrollHeight - scrollTop - clientHeight > 220);
  };

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  };

  const hasConversation = messages.length > 0 || Boolean(streamingContent) || isGenerating;

  return (
    <div className="relative flex flex-1 flex-col min-h-0 overflow-hidden bg-[var(--bg-primary)]">
      {/* Compact Top Header */}
      <header className="flex min-h-[3.25rem] sm:min-h-[3.5rem] shrink-0 w-full min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-primary)]/95 px-3 sm:px-5 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2 lg:hidden">
            <GuruLogo size={24} />
            <span className="text-sm font-semibold text-[var(--text-primary)]">GuruAI</span>
          </div>

          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            GuruAI — Everyday Assistant
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Language Quick Switcher */}
          {onLanguageChange && (
            <div className="hidden sm:flex items-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-0.5 text-[11px]">
              {[
                { id: 'english', label: 'EN' },
                { id: 'hindi', label: 'हिं' },
                { id: 'hinglish', label: 'Hinglish' },
              ].map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onLanguageChange(lang.id)}
                  className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                    aiLanguage === lang.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          )}

          {onNewChat && (
            <button
              type="button"
              onClick={onNewChat}
              title="New chat"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-color)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden xs:inline">New</span>
            </button>
          )}

          <button
            type="button"
            onClick={onQuickThemeToggle}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {currentTheme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {!user ? (
            <button
              type="button"
              onClick={() => onOpenAuth?.('login')}
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </button>
          ) : (
            <a
              href="/dashboard.html"
              title="User Dashboard Link"
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Dashboard</span>
            </a>
          )}
        </div>
      </header>

      {/* Scrollable Chat Body */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overscroll-y-contain px-3 sm:px-6 py-6"
      >
        {!hasConversation ? (
          <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center py-6">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
              <GuruLogo size={30} />
            </div>
            <h1 className="text-center text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              How can I help you today?
            </h1>
            <p className="mt-2 max-w-md text-center text-sm text-[var(--text-secondary)]">
              Simple, fast answers for study, coding, writing, and daily productivity — by HarshGuruJi.
            </p>

            {/* 6 Clean Category Cards */}
            <div className="mt-8 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {WELCOME_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => onPromptSelect?.(card.prompt)}
                    className="group flex flex-col items-start rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3.5 text-left hover:border-indigo-500/40 hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <Icon className="h-4 w-4 text-indigo-400" />
                      <span>{card.title}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)] line-clamp-2">
                      {card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-6 pb-4">
            {messages.map((msg, idx) => (
              <MessageBubble
                key={msg.id || idx}
                message={msg}
                onImageClick={onImageClick}
                onPreviewCode={onPreviewCode}
                onRegenerate={
                  msg.role === 'assistant' && idx === messages.length - 1 && !isGenerating
                    ? onRegenerate
                    : undefined
                }
              />
            ))}

            {(isGenerating || streamingContent || streamingReasoning) && (
              <MessageBubble
                message={{
                  role: 'assistant',
                  content: streamingContent,
                  reasoning: streamingReasoning,
                }}
                isStreaming={true}
                onPreviewCode={onPreviewCode}
              />
            )}
          </div>
        )}
      </div>

      {/* Scroll-to-Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to bottom"
          className="absolute bottom-4 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-md hover:bg-[var(--bg-hover)]"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
