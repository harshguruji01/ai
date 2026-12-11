'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Copy,
  CheckCircle2,
  Loader2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import QrCode from '@/components/QrCode';
import { GURU_PLANS, UPI_MERCHANT_VPA } from '@/lib/payment/pricing';

const PLANS = [GURU_PLANS['ali-baba'], GURU_PLANS['signature']];

export default function UpgradeModal({
  isOpen,
  onClose,
  user,
  initialPlan = 'ali-baba',
  onSuccess,
}) {
  const [selectedPlanId, setSelectedPlanId] = useState(
    initialPlan === 'signature' ? 'signature' : 'ali-baba'
  );
  const [email, setEmail] = useState(user?.email || '');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [order, setOrder] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('idle'); // idle | pending | paid | under_review
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utr, setUtr] = useState('');
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.email) setEmail(user.email);
  }, [user]);

  useEffect(() => {
    if (initialPlan === 'signature' || initialPlan === 'ali-baba') {
      setSelectedPlanId(initialPlan);
    }
  }, [initialPlan]);

  // Auto-verify polling every 3 seconds when order is pending
  useEffect(() => {
    if (!isOpen || !order?.orderId || paymentStatus !== 'pending') return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payment/status?orderId=${encodeURIComponent(order.orderId)}&email=${encodeURIComponent(email)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.order?.status === 'paid') {
          setPaymentStatus('paid');
          onSuccess?.(data);
        }
      } catch {
        // Ignore transient network blips during polling
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [isOpen, order, paymentStatus, email, onSuccess]);

  if (!isOpen) return null;

  const activePlan = GURU_PLANS[selectedPlanId] || GURU_PLANS['ali-baba'];

  const handleStartPayment = async () => {
    setError('');
    const targetEmail = (user?.email || email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Please enter your valid email address to link your subscription.');
      return;
    }

    setCreatingOrder(true);
    try {
      const res = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: activePlan.planId,
          email: targetEmail,
          name: user?.user_metadata?.full_name || targetEmail.split('@')[0],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not create UPI order.');
      }

      const upiId = '9839780675@fam';
      const upiUri =
        data.upiIntent && data.upiIntent.includes(upiId)
          ? data.upiIntent
          : `upi://pay?pa=${encodeURIComponent(upiId)}&pn=HarshGuruJi&am=${Number(activePlan.priceInr).toFixed(2)}&cu=INR&tr=${encodeURIComponent(data.orderId)}&tn=${encodeURIComponent(`GuruAI ${activePlan.name}`)}`;

      setOrder({
        orderId: data.orderId,
        amount: activePlan.priceInr,
        upiId,
        upiUri,
        planName: activePlan.name,
      });
      setPaymentStatus('pending');
    } catch (err) {
      setError(err.message || 'Failed to start UPI payment.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleCopyUpi = async () => {
    await navigator.clipboard.writeText('9839780675@fam');
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleUtrSubmit = async (e) => {
    e.preventDefault();
    if (!order?.orderId || !utr.trim()) return;
    setError('');
    setUtrSubmitting(true);
    try {
      const res = await fetch('/api/payment/submit-utr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.orderId,
          utr: utr.trim(),
          email: (user?.email || email).trim().toLowerCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit UTR.');
      setPaymentStatus('under_review');
    } catch (err) {
      setError(err.message);
    } finally {
      setUtrSubmitting(false);
    }
  };

  const resetCheckout = () => {
    setOrder(null);
    setPaymentStatus('idle');
    setUtr('');
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade GuruAI Plan"
    >
      <div className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-5 sm:p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-color)]">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              Instant UPI Auto-Verification
            </div>
            <h2 className="mt-2 text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
              Upgrade Your GuruAI Model
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Guru-Flash 1 is free & unlimited. Unlock Ali baba or Signature via UPI.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetCheckout();
              onClose?.();
            }}
            aria-label="Close upgrade modal"
            className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {paymentStatus === 'paid' ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
              Payment Verified & Unlocked!
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Your <strong>{order?.planName}</strong> subscription is now active. You can select the model directly in chat.
            </p>
            <button
              type="button"
              onClick={() => {
                resetCheckout();
                onClose?.();
              }}
              className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Start Chatting
            </button>
          </div>
        ) : order ? (
          /* QR & Auto-Verify Checkout View */
          <div className="mt-5 space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4 sm:p-5">
              <div className="shrink-0">
                <QrCode value={order.upiUri} size={184} alt="Pay via UPI 9839780675@fam" />
              </div>

              <div className="flex-1 space-y-3 text-center sm:text-left min-w-0">
                <div>
                  <span className="text-xs text-[var(--text-muted)]">Amount to Pay</span>
                  <div className="text-2xl font-bold text-[var(--text-primary)]">
                    ₹{order.amount}
                    <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">
                      ({order.planName})
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <code className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)]">
                    {UPI_MERCHANT_VPA || '9839780675@fam'}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy UPI'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <a
                    href={order.upiUri}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Pay via UPI App
                  </a>
                  <button
                    type="button"
                    onClick={resetCheckout}
                    className="rounded-xl border border-[var(--border-color)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    Change Plan
                  </button>
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-emerald-400 pt-1">
                  {paymentStatus === 'pending' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Listening for automatic payment verification...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>UTR submitted and queued for verification.</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {paymentStatus === 'pending' && (
              <form onSubmit={handleUtrSubmit} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4 space-y-2.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Paid via QR and didn&apos;t auto-confirm yet? Enter 12-digit UTR / Ref No:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder="e.g. 432198765432"
                    className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={utrSubmitting || !utr.trim()}
                    className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-color)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    {utrSubmitting ? 'Submitting...' : 'Submit UTR'}
                  </button>
                </div>
              </form>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        ) : (
          /* Plan Selection View */
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PLANS.map((plan) => {
                const selected = plan.planId === selectedPlanId;
                return (
                  <button
                    key={plan.planId}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.planId)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-[var(--border-color)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {plan.name}
                        </span>
                        <span className="text-lg font-bold text-indigo-400">
                          ₹{plan.priceInr}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-1.5">
                        {plan.features.map((f) => (
                          <li key={f} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </button>
                );
              })}
            </div>

            {!user?.email && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Account Email (for instant model activation)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[var(--text-muted)]">
                UPI ID: <strong className="text-[var(--text-secondary)]">9839780675@fam</strong>
              </span>
              <button
                type="button"
                onClick={handleStartPayment}
                disabled={creatingOrder}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {creatingOrder ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating QR...
                  </>
                ) : (
                  <>Proceed to Pay ₹{activePlan.priceInr}</>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
