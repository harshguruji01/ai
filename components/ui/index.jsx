'use client';

import React from 'react';

export function UiButton({
  children,
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 disabled:pointer-events-none select-none';
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-500 active:bg-indigo-700',
    secondary:
      'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-hover)]',
    ghost: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
    danger: 'bg-rose-600/15 text-rose-500 border border-rose-500/25 hover:bg-rose-600/25',
  };
  const sizes = {
    sm: 'min-h-[36px] px-3 text-xs',
    md: 'min-h-[42px] px-4 text-sm',
    icon: 'h-10 w-10 min-h-[40px] min-w-[40px] p-0',
  };

  return (
    <button
      className={`${base} ${variants[variant] || variants.secondary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function UiCard({ children, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function UiBadge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-color)]',
    accent: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25',
    success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
    warning: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tones[tone] || tones.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
