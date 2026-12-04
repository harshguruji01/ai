'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CheckCircle2,
  Clock,
  Cpu,
  CreditCard,
  Crown,
  ExternalLink,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle
} from 'lucide-react';

const MODEL_META = [
  { id: 'guru-flash-1.1', name: 'Guru-Flash 1.1', plan: 'Free Starter', desc: 'Fast everyday assistant for quick coding, writing & Q&A.' },
  { id: 'guru-flash-1.2', name: 'Guru-Flash 1.2', plan: 'Free Member', desc: 'Enhanced reasoning & web-ready responses for signed-in users.' },
  { id: 'guru-flash-1.3', name: 'Guru-Flash 1.3', plan: 'Guru-Flash 1.3 Pro (₹399)', desc: 'High-speed pro intelligence with 500 daily messages & 64K context.' },
  { id: 'guru-argon-1.4', name: 'Guru-Argon 1.4', plan: 'Guru-Argon 1.4 Elite (₹1,299)', desc: 'Deep multi-step engineering, architecture & analytical reasoning.' },
  { id: 'guru-argon-1.5', name: 'Guru-Argon 1.5', plan: 'Guru-Argon 1.5 Ultra (₹2,099)', desc: 'Flagship GuruAI model with maximum context & priority compute.' }
];

function fmtDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(d);
  }
}

function statusPill(status) {
  const s = (status || '').toLowerCase();
  if (s === 'approved' || s === 'active') {
    return <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300"><CheckCircle2 className="h-3 w-3" /> APPROVED</span>;
  }
  if (s === 'under_review') {
    return <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300"><Clock className="h-3 w-3" /> UNDER REVIEW</span>;
  }
  if (s === 'rejected') {
    return <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300"><XCircle className="h-3 w-3" /> REJECTED</span>;
  }
  return <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">AWAITING PAYMENT</span>;
}

export function useCustomerPaymentData() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/customer/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json.success) setData(json);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 10000);
    return () => clearInterval(timer);
  }, [refresh]);

  return { data, loading, refresh };
}

export function CustomerOverviewPaymentWidgets({ data, onNavigate }) {
  if (!data) return null;
  const { summary, activePlan, purchases } = data;
  const latestApproved = purchases?.find((p) => p.status === 'approved');
  const latestRejected = purchases?.find((p) => p.status === 'rejected');

  return (
    <div className="space-y-6">
      {/* 4 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button onClick={() => onNavigate('plans')} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50">
          <div className="text-xs text-slate-400">Active Plans</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-400">{summary?.activePlans || 0}</div>
        </button>
        <button onClick={() => onNavigate('purchases')} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-sky-500/50">
          <div className="text-xs text-slate-400">Total Purchases</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{summary?.totalPurchases || 0}</div>
        </button>
        <button onClick={() => onNavigate('pending')} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-amber-500/50">
          <div className="text-xs text-slate-400">Pending Payments</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-400">{summary?.pendingPayments || 0}</div>
        </button>
        <button onClick={() => onNavigate('models')} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-left transition hover:border-violet-500/50">
          <div className="text-xs text-slate-400">Available AI Models</div>
          <div className="mt-1 text-2xl font-extrabold text-violet-400">{summary?.availableModels || 2}</div>
        </button>
      </div>

      {/* Current Active Plan or Approved Purchase Experience */}
      {activePlan ? (
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/10 via-slate-900/80 to-sky-500/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> YOUR PREMIUM PLAN IS ACTIVE!
              </div>
              <h3 className="mt-2 text-xl font-extrabold text-white">{activePlan.planName}</h3>
              <p className="mt-1 text-xs text-slate-300">
                Thank you for purchasing a GuruAI premium plan. Your payment has been successfully verified, and your selected AI model ({activePlan.aiModel}) is now available.
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                <span>AI Model: <strong className="text-sky-300">{activePlan.aiModel}</strong></span>
                <span>Activated: <strong className="text-white">{fmtDate(activePlan.activatedAt)}</strong></span>
                <span>Expires: <strong className="text-white">{fmtDate(activePlan.expiresAt)}</strong></span>
                {latestApproved && <span>Order: <strong className="text-white">{latestApproved.orderId}</strong></span>}
              </div>
            </div>
            <Link
              href={`/?model=${encodeURIComponent(activePlan.aiModel)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400"
            >
              <Sparkles className="h-4 w-4" /> LAUNCH YOUR AI MODEL
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-sky-400">Current Active Plan</div>
            <h3 className="mt-1 text-lg font-bold text-white">Free Tier (Guru-Flash 1.1 &amp; 1.2)</h3>
            <p className="mt-1 text-xs text-slate-400">Upgrade to unlock Guru-Flash 1.3, Guru-Argon 1.4, or Guru-Argon 1.5 with higher daily limits.</p>
          </div>
          <Link href="/buy_plans" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white">
            <Crown className="h-4 w-4" /> Upgrade Plan
          </Link>
        </div>
      )}

      {/* Rejected Payment Alert if latest purchase failed */}
      {latestRejected && !activePlan && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-5">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-rose-400" />
            <div className="flex-1">
              <div className="text-sm font-extrabold text-rose-300">PAYMENT VERIFICATION FAILED</div>
              <p className="mt-1 text-xs text-slate-300">
                Your payment could not be verified. Please review the reason below and contact support or create a new purchase request with valid payment details.
              </p>
              <div className="mt-2 rounded-lg bg-slate-950/70 p-3 text-xs text-rose-200">
                Order <strong>{latestRejected.orderId}</strong> · UTR <strong>{latestRejected.utr || '—'}</strong> · Reason: <strong>{latestRejected.rejectionReason || 'Verification failed'}</strong>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => onNavigate('purchases')} className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-200">VIEW REASON</button>
                <a href="mailto:info@webguruji.online" className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200">CONTACT SUPPORT</a>
                <Link href="/buy_plans" className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950">BUY A PLAN AGAIN</Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerPaymentSection({ activeTab, data, onRefresh }) {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const purchases = data?.purchases || [];
  const unlockedSet = new Set(data?.unlockedModels || ['guru-flash-1.1', 'guru-flash-1.2']);
  const notifications = data?.notifications || [];

  async function markNotificationRead(id) {
    await fetch('/api/customer/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_read', notificationId: id })
    });
    onRefresh();
  }

  async function markAllRead() {
    await fetch('/api/customer/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all_read' })
    });
    onRefresh();
  }

  if (activeTab === 'plans') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">My Plans &amp; Subscriptions</h2>
          <Link href="/buy_plans" className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950">Browse All Plans</Link>
        </div>
        {data?.activePlan ? (
          <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6 space-y-2">
            <div className="text-xs font-bold text-emerald-400">ACTIVE SUBSCRIPTION</div>
            <div className="text-xl font-extrabold text-white">{data.activePlan.planName}</div>
            <div className="text-xs text-slate-300">Unlocked Model: <strong>{data.activePlan.aiModel}</strong></div>
            <div className="text-xs text-slate-400">Valid until: {fmtDate(data.activePlan.expiresAt)}</div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-xs text-slate-400">
            No active paid subscription yet. Visit <Link href="/buy_plans" className="text-sky-400 underline">Buy Plans</Link> to upgrade.
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'purchases' || activeTab === 'payments' || activeTab === 'pending') {
    const list = activeTab === 'pending'
      ? purchases.filter((p) => p.status === 'under_review' || p.status === 'awaiting_payment')
      : purchases;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">
            {activeTab === 'pending' ? 'Pending Verification' : activeTab === 'payments' ? 'Payment History' : 'My Purchases'}
          </h2>
          <button onClick={onRefresh} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
          </button>
        </div>

        {!list.length ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-xs text-slate-400">
            No orders found in this view.
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((p) => (
              <div key={p.orderId} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-sky-300">{p.orderId}</span>
                    {statusPill(p.status)}
                  </div>
                  <div className="mt-1 text-sm font-bold text-white">{p.planName} · <span className="text-violet-300">{p.aiModel}</span></div>
                  <div className="mt-1 text-xs text-slate-400">
                    Amount: <strong className="text-white">₹{p.amount}</strong> · UTR: <span className="font-mono text-amber-300">{p.utr || 'Not submitted'}</span> · {fmtDate(p.createdAt)}
                  </div>
                </div>
                <button onClick={() => setSelectedOrder(p)} className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20">
                  Track / Details
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Order Tracking Timeline Modal */}
        {selectedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0b1020] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-bold uppercase text-sky-400">Order Payment Tracking</div>
                  <div className="font-mono text-sm font-extrabold text-white">{selectedOrder.orderId}</div>
                </div>
                <button onClick={() => setSelectedOrder(null)} className="rounded-lg bg-slate-800 px-3 py-1 text-xs text-slate-300">Close</button>
              </div>

              <div className="space-y-3 text-xs">
                {[
                  { label: 'STEP 1 — Plan Selected', done: true },
                  { label: 'STEP 2 — Payment Initiated', done: true },
                  { label: 'STEP 3 — UTR Submitted', done: Boolean(selectedOrder.utr) },
                  { label: 'STEP 4 — Admin Verification', done: selectedOrder.status === 'under_review' || selectedOrder.status === 'approved' || selectedOrder.status === 'rejected' },
                  { label: `STEP 5 — Payment ${selectedOrder.status === 'rejected' ? 'Rejected' : 'Approved'}`, done: selectedOrder.status === 'approved' || selectedOrder.status === 'rejected' }
                ].map((step, i) => (
                  <div key={i} className={`flex items-center gap-3 rounded-xl border p-3 ${step.done ? 'border-emerald-500/30 bg-emerald-500/10 text-white' : 'border-slate-800 bg-slate-950/60 text-slate-500'}`}>
                    <CheckCircle2 className={`h-4 w-4 ${step.done ? 'text-emerald-400' : 'text-slate-600'}`} />
                    <span className="font-semibold">{step.label}</span>
                  </div>
                ))}
              </div>

              {selectedOrder.status === 'under_review' && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <strong>UNDER REVIEW:</strong> Your payment details have been submitted successfully. Our administration team is verifying your transaction.
                </div>
              )}
              {selectedOrder.status === 'rejected' && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <strong>PAYMENT VERIFICATION FAILED:</strong> {selectedOrder.rejectionReason || 'Transaction could not be verified.'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'models') {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-white">My AI Models</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {MODEL_META.map((m) => {
            const unlocked = unlockedSet.has(m.id);
            return (
              <div key={m.id} className={`rounded-2xl border p-5 flex flex-col justify-between ${unlocked ? 'border-emerald-500/35 bg-slate-900/80' : 'border-slate-800 bg-slate-950/70'}`}>
                <div>
                  <div className="flex items-center justify-between">
                    <Cpu className={`h-5 w-5 ${unlocked ? 'text-emerald-400' : 'text-slate-500'}`} />
                    {unlocked ? (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">UNLOCKED</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-400"><Lock className="h-3 w-3" /> LOCKED</span>
                    )}
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-white">{m.name}</h3>
                  <div className="text-[11px] font-semibold text-sky-400">{m.plan}</div>
                  <p className="mt-2 text-xs text-slate-400">{m.desc}</p>
                </div>
                <div className="mt-4">
                  {unlocked ? (
                    <Link href={`/?model=${encodeURIComponent(m.id)}`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400">
                      Launch Model <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <Link href="/buy_plans" className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400">
                      View Plans
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeTab === 'notifications') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Notifications</h2>
          {notifications.some((n) => !n.is_read) && (
            <button onClick={markAllRead} className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200">Mark all read</button>
          )}
        </div>
        {!notifications.length ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-xs text-slate-400">
            <Bell className="mx-auto mb-2 h-6 w-6 text-slate-500" />
            No notifications yet.
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div key={n.id} onClick={() => !n.is_read && markNotificationRead(n.id)} className={`cursor-pointer rounded-2xl border p-4 transition ${n.is_read ? 'border-slate-800 bg-slate-950/60' : 'border-sky-500/40 bg-sky-500/10'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">{n.title}</div>
                  <div className="text-[11px] text-slate-400">{fmtDate(n.created_at)}</div>
                </div>
                <p className="mt-1 text-xs text-slate-300">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
}
