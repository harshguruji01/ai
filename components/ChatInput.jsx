'use client';

import React, { useRef, useEffect, useState } from 'react';
import {
  ArrowUp,
  Square,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Mic,
  MicOff,
  ChevronDown,
  X,
  Check,
  Sparkles,
} from 'lucide-react';
import { GURU_MODELS, normalizeModelId } from '@/lib/payment/pricing';

const SLASH_COMMANDS = [
  { cmd: '/explain', desc: 'Explain a concept simply with examples', template: 'Explain clearly with real-world examples: ' },
  { cmd: '/summarize', desc: 'Condense text into key bullet points', template: 'Summarize the following into concise bullet points:\n\n' },
  { cmd: '/code', desc: 'Write clean, well-commented code', template: 'Write clean, production-ready code for: ' },
  { cmd: '/debug', desc: 'Find and fix bugs in code or logs', template: 'Debug and fix the issue in this code/error:\n\n' },
  { cmd: '/translate', desc: 'Translate between English, Hindi & Hinglish', template: 'Translate accurately to Hindi / English: ' },
  { cmd: '/quiz', desc: 'Generate a 5-question MCQ quiz', template: 'Create a 5-question multiple-choice quiz with answers on: ' },
  { cmd: '/plan', desc: 'Break a goal into a step-by-step plan', template: 'Create a step-by-step actionable plan for: ' },
];

export default function ChatInput({
  inputPrompt,
  setInputPrompt,
  onSendMessage,
  onStopGeneration,
  isGenerating,
  isImageMode,
  setIsImageMode,
  isLoggedIn,
  onOpenLoginPrompt,
  activeModel = 'guru-flash-1.1',
  setActiveModel,
  unlockedModels = ['guru-flash-1.1'],
  onOpenUpgrade,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [recognitionInstance, setRecognitionInstance] = useState(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);

  const currentModelId = normalizeModelId(activeModel);
  const activeModelMeta = GURU_MODELS.find((m) => m.id === currentModelId) || GURU_MODELS[0];

  const isModelUnlocked = (id) => {
    if (id === 'guru-flash-1.1') return true;
    if (id === 'guru-flash-1.2' && !isLoggedIn) return false;
    return Array.isArray(unlockedModels) && unlockedModels.includes(id);
  };

  // Slash command matches when prompt starts with /
  const showSlashMenu =
    inputPrompt.startsWith('/') && !inputPrompt.includes(' ') && !inputPrompt.includes('\n');
  const filteredSlash = showSlashMenu
    ? SLASH_COMMANDS.filter((c) => c.cmd.startsWith(inputPrompt.toLowerCase()))
    : [];

  useEffect(() => {
    setSlashIndex(0);
  }, [inputPrompt]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [inputPrompt]);

  // Close model dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Speech recognition setup
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        setSpeechSupported(true);
        const rec = new SR();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-IN';
        rec.onresult = (event) => {
          let transcript = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript) {
            setInputPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
        };
        rec.onend = () => setIsListening(false);
        rec.onerror = () => setIsListening(false);
        setRecognitionInstance(rec);
      }
    }
  }, [setInputPrompt]);

  const toggleVoice = () => {
    if (!recognitionInstance) return;
    if (isListening) {
      recognitionInstance.stop();
      setIsListening(false);
    } else {
      try {
        recognitionInstance.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleFileChange = (e) => {
    if (!isLoggedIn) {
      e.target.value = '';
      onOpenLoginPrompt?.();
      return;
    }

    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedFiles((prev) => [
          ...prev.slice(0, 2),
          { name: file.name, type: file.type, dataUrl: reader.result },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const submitMessage = () => {
    if (!inputPrompt.trim() && attachedFiles.length === 0) return;
    if (attachedFiles.length > 0 && !isLoggedIn) {
      onOpenLoginPrompt?.();
      return;
    }

    onSendMessage?.(attachedFiles[0]?.dataUrl || null);
    setAttachedFiles([]);
  };

  const applySlashCommand = (item) => {
    setInputPrompt(item.template);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (filteredSlash.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % filteredSlash.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySlashCommand(filteredSlash[slashIndex] || filteredSlash[0]);
        return;
      }
      if (e.key === 'Escape') {
        setInputPrompt('');
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && (inputPrompt.trim() || attachedFiles.length > 0)) {
        submitMessage();
      }
    }
  };

  const handleSendClick = () => {
    if (isGenerating) {
      onStopGeneration?.();
      return;
    }
    submitMessage();
  };

  return (
    <div className="mx-auto w-full max-w-3xl relative">
      {/* Slash Command Palette */}
      {filteredSlash.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-30">
          <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
            Slash Commands
          </div>
          {filteredSlash.map((item, idx) => (
            <button
              key={item.cmd}
              type="button"
              onClick={() => applySlashCommand(item)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                idx === slashIndex
                  ? 'bg-indigo-600/15 text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span className="font-mono font-semibold text-indigo-400">{item.cmd}</span>
              <span className="truncate pl-3 text-[var(--text-muted)]">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Composer Pill */}
      <div className="rounded-3xl border border-[var(--border-color)] bg-[var(--composer-bg)] px-3 pt-2.5 pb-2 shadow-sm focus-within:border-indigo-500/60 transition-colors">
        {/* Attached Files Preview */}
        {attachedFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {attachedFiles.map((f, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
              >
                <span className="max-w-[140px] truncate">{f.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[var(--text-muted)] hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={inputPrompt}
          onChange={(e) => setInputPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Reply GuruAI.."
          className="w-full resize-none bg-transparent px-2 py-1 text-base sm:text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none max-h-[180px]"
        />

        {/* Bottom Toolbar */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            {/* Attach */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.txt,.md,.json,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                if (!isLoggedIn) {
                  onOpenLoginPrompt?.();
                  return;
                }
                fileInputRef.current?.click();
              }}
              title="Attach image or file"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            {/* Image Generation Toggle */}
            <button
              type="button"
              onClick={() => {
                if (!isLoggedIn) {
                  onOpenLoginPrompt?.();
                  return;
                }
                setIsImageMode?.(!isImageMode);
              }}
              title="Create Image"
              className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors ${
                isImageMode
                  ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ImageIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Image</span>
            </button>

            {/* 3-Model Selector */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((o) => !o)}
                className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                <span className="truncate max-w-[100px] sm:max-w-none">{activeModelMeta.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              </button>

              {modelMenuOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-1.5 shadow-xl z-40">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                    Select GuruAI Model
                  </div>
                  {GURU_MODELS.map((m) => {
                    const unlocked = isModelUnlocked(m.id);
                    const selected = m.id === currentModelId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setModelMenuOpen(false);
                          if (!unlocked) {
                            if (m.id === 'guru-flash-1.2') {
                              if (!isLoggedIn) onOpenLoginPrompt?.();
                              return;
                            }
                            onOpenUpgrade?.(m.id);
                            return;
                          }
                          setActiveModel?.(m.id);
                        }}
                        className={`flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? 'bg-indigo-600/15 text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {m.name}
                            </span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                unlocked
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : 'bg-amber-500/10 text-amber-400'
                              }`}
                            >
                              {unlocked ? 'Unlocked' : m.badge}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] line-clamp-1">
                            {m.shortDesc}
                          </p>
                        </div>
                        <div className="mt-0.5 shrink-0">
                          {selected ? (
                            <Check className="h-4 w-4 text-indigo-400" />
                          ) : !unlocked ? (
                            <Lock className="h-3.5 w-3.5 text-amber-400" />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                title={isListening ? 'Stop listening' : 'Voice input'}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  isListening
                    ? 'bg-rose-500/20 text-rose-400 animate-pulse'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={handleSendClick}
              disabled={!isGenerating && !inputPrompt.trim() && attachedFiles.length === 0}
              aria-label={isGenerating ? 'Stop generating' : 'Send message'}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isGenerating
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : inputPrompt.trim() || attachedFiles.length > 0
                  ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'bg-[var(--bg-hover)] text-[var(--text-muted)] cursor-not-allowed'
              }`}
            >
              {isGenerating ? <Square className="h-3.5 w-3.5 fill-current" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
        GuruAI by HarshGuruJi can make mistakes. Verify important information.
      </p>
    </div>
  );
}
