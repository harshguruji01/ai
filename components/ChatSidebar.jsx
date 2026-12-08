'use client';

import React, { useState, useMemo } from 'react';
import {
  Plus,
  MessageSquare,
  Trash2,
  Edit2,
  Check,
  X,
  Search,
  Settings,
  LogOut,
  LogIn,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Sparkles,
  Pin,
  Download,
} from 'lucide-react';
import GuruLogo from '@/components/GuruLogo';

function groupConversationsByDate(conversations) {
  const groups = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    'Previous 30 Days': [],
    Older: [],
  };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const sevenDaysStart = todayStart - 7 * 86400000;
  const thirtyDaysStart = todayStart - 30 * 86400000;

  conversations.forEach((conv) => {
    if (conv.pinned) {
      groups.Pinned.push(conv);
      return;
    }
    const timestamp = new Date(conv.updated_at || conv.created_at || Date.now()).getTime();
    if (timestamp >= todayStart) groups.Today.push(conv);
    else if (timestamp >= yesterdayStart) groups.Yesterday.push(conv);
    else if (timestamp >= sevenDaysStart) groups['Previous 7 Days'].push(conv);
    else if (timestamp >= thirtyDaysStart) groups['Previous 30 Days'].push(conv);
    else groups.Older.push(conv);
  });

  return groups;
}

export default function ChatSidebar({
  isOpen,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
  conversations = [],
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onTogglePinConversation,
  user,
  onOpenSettings,
  onLogout,
  currentTheme = 'dark',
  onQuickThemeToggle,
  onOpenAuth,
  onOpenUpgrade,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter((c) => (c.title || '').toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const groupedConversations = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const startRename = (conv, e) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title || '');
  };

  const submitRename = (id, e) => {
    e?.stopPropagation();
    if (editTitle.trim() && onRenameConversation) {
      onRenameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const handleDeleteClick = (id, e) => {
    e.stopPropagation();
    if (deleteConfirmId === id) {
      onDeleteConversation?.(id);
      setDeleteConfirmId(null);
    } else {
      setDeleteConfirmId(id);
      setTimeout(() => setDeleteConfirmId((prev) => (prev === id ? null : prev)), 3000);
    }
  };

  return (
    <>
      {/* Mobile/Tablet Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        aria-label="Chat history sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex min-h-0 flex-shrink-0 flex-col justify-between overflow-hidden border-r border-[var(--border-color)] bg-[var(--bg-secondary)] transition-all duration-200 ease-out lg:static lg:z-auto ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'w-[272px] lg:w-[68px]' : 'w-[272px] lg:w-[260px]'}`}
      >
        {/* Top Brand + Collapse Row */}
        <div className="flex h-14 shrink-0 items-center justify-between px-3">
          {!isCollapsed ? (
            <button
              type="button"
              onClick={() => {
                onNewChat?.();
                onClose?.();
              }}
              className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
            >
              <GuruLogo size={26} />
              <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                GuruAI
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              className="hidden lg:flex h-10 w-10 mx-auto items-center justify-center rounded-xl hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </button>
          )}

          <div className="flex items-center gap-1">
            {!isCollapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                className="hidden lg:flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar"
              className="flex lg:hidden h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* New Chat Button */}
        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={() => {
              onNewChat?.();
              onClose?.();
            }}
            title="New Chat"
            className={`flex w-full items-center gap-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors min-h-[42px] ${
              isCollapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <Plus className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className={isCollapsed ? 'lg:hidden' : ''}>New chat</span>
          </button>
        </div>

        {/* Search Conversations (expanded only) */}
        {!isCollapsed && (
          <div className="px-3 pb-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* History List */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain px-2 py-1 space-y-4">
          {!isCollapsed &&
            Object.entries(groupedConversations).map(([groupName, items]) => {
              if (!items.length) return null;
              return (
                <div key={groupName}>
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                    {groupName}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((conv) => {
                      const isActive = conv.id === activeConversationId;
                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            if (editingId !== conv.id) {
                              onSelectConversation?.(conv.id);
                              onClose?.();
                            }
                          }}
                          className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm cursor-pointer transition-colors min-h-[38px] ${
                            isActive
                              ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />

                          {editingId === conv.id ? (
                            <div
                              className="flex flex-1 items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') submitRename(conv.id, e);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                autoFocus
                                className="w-full rounded bg-[var(--bg-primary)] px-1.5 py-0.5 text-xs text-[var(--text-primary)] outline-none ring-1 ring-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={(e) => submitRename(conv.id, e)}
                                className="p-1 text-emerald-400 hover:text-emerald-300"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="flex-1 truncate text-[13px]">
                                {conv.title || 'New Chat'}
                              </span>
                              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                {onTogglePinConversation && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onTogglePinConversation(conv.id, !conv.pinned);
                                    }}
                                    title={conv.pinned ? 'Unpin' : 'Pin'}
                                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                  >
                                    <Pin className={`h-3 w-3 ${conv.pinned ? 'text-indigo-400' : ''}`} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => startRename(conv, e)}
                                  title="Rename"
                                  className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteClick(conv.id, e)}
                                  title={deleteConfirmId === conv.id ? 'Click again to delete' : 'Delete'}
                                  className={`rounded p-1 ${
                                    deleteConfirmId === conv.id
                                      ? 'text-rose-500 bg-rose-500/10'
                                      : 'text-[var(--text-muted)] hover:text-rose-400'
                                  }`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

          {!isCollapsed && filteredConversations.length === 0 && (
            <div className="px-3 py-8 text-center text-xs text-[var(--text-muted)]">
              {user
                ? searchQuery
                  ? 'No matching conversations'
                  : 'Your recent chats will appear here'
                : 'Sign in to save & sync your chat history'}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 border-t border-[var(--border-color)] p-2.5 space-y-1">
          <button
            type="button"
            onClick={() => {
              onOpenUpgrade?.();
              onClose?.();
            }}
            title="Upgrade Plan"
            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-indigo-400 hover:bg-indigo-500/10 transition-colors min-h-[38px] ${
              isCollapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className={isCollapsed ? 'lg:hidden' : ''}>Upgrade (Ali baba / Signature)</span>
          </button>

          {user && (
            <a
              href="/dashboard.html"
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors min-h-[38px] ${
                isCollapsed ? 'lg:justify-center lg:px-0' : ''
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span className={isCollapsed ? 'lg:hidden' : ''}>Dashboard</span>
            </a>
          )}

          <a
            href="/download.html"
            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors min-h-[38px] ${
              isCollapsed ? 'lg:justify-center lg:px-0' : ''
            }`}
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className={isCollapsed ? 'lg:hidden' : ''}>Get GuruAI App</span>
          </a>

          <div className={`flex items-center gap-1 pt-1 ${isCollapsed ? 'lg:flex-col' : ''}`}>
            <button
              type="button"
              onClick={onQuickThemeToggle}
              title="Toggle theme"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              {currentTheme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenSettings?.();
                onClose?.();
              }}
              title="Settings"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Settings className="h-4 w-4" />
            </button>

            {!isCollapsed && (
              user ? (
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex flex-1 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors min-w-0"
                >
                  <span className="truncate">{user.email}</span>
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAuth?.('login');
                    onClose?.();
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign in</span>
                </button>
              )
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
