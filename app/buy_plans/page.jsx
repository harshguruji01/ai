'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ShieldCheck,
  Copy,
  Check,
  Loader2,
  ExternalLink,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { GURU_PLANS, UPI_MERCHANT_VPA } from '@/lib/payment/pricing';
import QrCode from '@/components/QrCode';
import GuruLogo from '@/components/GuruLogo';

const PLANS = [GURU_PLANS['ali-baba'], GURU_PLANS['signature']];

export default function BuyPlansPage() {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(null);
  const [order, setOrder] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('idle');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utr, setUtr] = useState('');
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!mounted) return;
        if (data?.user) {
          setUser(data.user);
          setEmail(data.user.email || '');
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [supabase]);

  // Auto-verify polling every 3s
  useEffect(() => {
    if (!order?.orderId || paymentStatus !== 'pending') return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/payment/status?orderId=${encodeURIComponent(order.orderId)}&email=${encodeURIComponent(email)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.order?.status === 'paid') {
          setPaymentStatus('paid');
        }
      } catch {}
    }, 3000);
    return () => clearInterval(interval);
  }, [order, paymentStatus, email]);

  async function handleBuy(plan) {
    setError('');
    const targetEmail = (user?.email || email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Please enter your valid email address before proceeding.');
      return;
    }

    setLoadingPlan(plan.planId);
    try {
      const res = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.planId,
          email: targetEmail,
          name: user?.user_metadata?.full_name || targetEmail.split('@')[0],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not initialize payment order.');
      }

      const upiId = '9839780675@fam';
      const upiUri =
        data.upiIntent && data.upiIntent.includes(upiId)
          ? data.upiIntent
          : `upi://pay?pa=${encodeURIComponent(upiId)}&pn=HarshGuruJi&am=${Number(plan.priceInr).toFixed(2)}&cu=INR&tr=${encodeURIComponent(data.orderId)}&tn=${encodeURIComponent(`GuruAI ${plan.name}`)}`;

      setOrder({
        orderId: data.orderId,
        amount: plan.priceInr,
        upiId,
        upiUri,
        planName: plan.name,
      });
      setPaymentStatus('pending');
    } catch (err) {
      setError(err.message || 'Payment initialization failed.');
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleUtrSubmit(e) {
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
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Chat
          </Link>
          <div className="flex items-center gap-2">
            <GuruLogo size={24} />
            <span className="text-sm font-semibold">GuruAI Plans</span>
          </div>
        </div>

        {/* Heading */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" />
            UPI: {UPI_MERCHANT_VPA || '9839780675@fam'} • Auto-Verification
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Simple, Transparent AI Plans
          </h1>
          <p className="mx-auto max-w-xl text-sm text-[var(--text-secondary)]">
            <strong>Guru-Flash 1</strong> is free & unlimited for everyone. Upgrade to{' '}
            <strong>Ali baba (₹399)</strong> or <strong>Signature (₹999)</strong> anytime.
          </p>
        </div>

        {paymentStatus === 'paid' ? (
          <div className="mx-auto max-w-md rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
            <h2 className="text-xl font-bold">Payment Verified!</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Your <strong>{order?.planName}</strong> access is now unlocked.
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Open GuruAI Chat
            </Link>
          </div>
        ) : order ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <QrCode value={order.upiUri} size={196} alt="Pay via UPI 9839780675@fam" />
              <div className="flex-1 space-y-3 text-center sm:text-left">
                <div className="text-xs text-[var(--text-muted)]">{order.planName}</div>
                <div className="text-3xl font-bold">₹{order.amount}</div>
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <code className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1 text-xs font-mono">
                    9839780675@fam
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText('9839780675@fam');
                      setCopiedUpi(true);
                      setTimeout(() => setCopiedUpi(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-xs"
                  >
                    {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUpi ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                  <a
                    href={order.upiUri}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Pay with UPI App
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setOrder(null);
                      setPaymentStatus('idle');
                    }}
                    className="rounded-xl border border-[var(--border-color)] px-3 py-2 text-xs text-[var(--text-secondary)]"
                  >
                    Back
                  </button>
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-emerald-400">
                  {paymentStatus === 'pending' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Waiting for automatic verification...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>UTR submitted for verification.</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {paymentStatus === 'pending' && (
              <form onSubmit={handleUtrSubmit} className="pt-3 border-t border-[var(--border-color)] space-y-2">
                <label className="block text-xs text-[var(--text-secondary)]">
                  Manual Fallback — Enter 12-digit UPI UTR if already paid:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder="UTR / Reference Number"
                    className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={utrSubmitting || !utr.trim()}
                    className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-hover)] disabled:opacity-50"
                  >
                    {utrSubmitting ? 'Submitting...' : 'Submit UTR'}
                  </button>
                </div>
              </form>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        ) : (
          <>
            {!user?.email && (
              <div className="mx-auto max-w-md">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Your Email Address (required for activation)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            {error && <p className="text-center text-xs text-rose-400">{error}</p>}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {PLANS.map((plan) => (
                <div
                  key={plan.planId}
                  className="flex flex-col justify-between rounded-3xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-semibold">{plan.name}</h2>
                      <span className="text-2xl font-bold text-indigo-400">₹{plan.priceInr}</span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">30-day access • Instant UPI QR</p>
                    <ul className="mt-5 space-y-2.5">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBuy(plan)}
                    disabled={loadingPlan === plan.planId}
                    className="mt-6 w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                  >
                    {loadingPlan === plan.planId
                      ? 'Generating UPI QR...'
                      : `Pay ₹${plan.priceInr} via UPI`}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
