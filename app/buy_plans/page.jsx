'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Sparkles, ShieldCheck, Zap, ArrowRight, Crown, Cpu } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { GURU_PLANS } from '@/lib/payment/pricing';

const PLANS = Object.values(GURU_PLANS);

export default function BuyPlansPage() {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      if (data?.user) {
        setUser(data.user);
        setEmail(data.user.email || '');
      }
    }).catch(() => {});
    return () => { mounted = false; };
  }, [supabase]);

  async function handleBuy(plan) {
    setError('');
    const targetEmail = (user?.email || email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      setError('Please enter your valid registered email address before proceeding to payment.');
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
          name: user?.user_metadata?.full_name || targetEmail.split('@')[0]
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not initialize payment order.');
      }
      try {
        localStorage.setItem('guru_ai_last_upgrade_email', targetEmail);
      } catch {}
      const checkoutUrl = new URL('https://payment.webguruji.online/');
      checkoutUrl.searchParams.set('orderId', data.orderId);
      if (data.checkoutToken) {
        checkoutUrl.searchParams.set('checkoutToken', data.checkoutToken);
      }
      if (data.paymentToken) {
        checkoutUrl.searchParams.set('token', data.paymentToken);
      }
      checkoutUrl.searchParams.set('email', targetEmail);
      checkoutUrl.searchParams.set('plan', plan.planId);
      checkoutUrl.searchParams.set('src', 'buy_plans');
      window.location.href = checkoutUrl.toString();
    } catch (err) {
      setError(err.message || 'Failed to create checkout order.');
      setLoadingPlan(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#070911] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070911]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg text-white">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>GuruAI <span className="text-xs font-semibold text-sky-400">by HarshGuruJi</span></span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/plan" className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white">
              Plan Details
            </Link>
            <Link href="/dashboard" className="rounded-lg bg-slate-800 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-700">
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-1 text-xs font-semibold text-sky-300">
            <Crown className="h-3.5 w-3.5" />
            <span>Official GuruAI Premium Plans</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Unlock Next-Gen <span className="bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">GuruAI Models</span>
          </h1>
          <p className="mt-4 text-sm text-slate-400 sm:text-base">
            Select your plan, complete instant UPI payment on our secure gateway, submit your UTR, and get your model unlocked after verification.
          </p>
        </div>

        {/* Account Email Confirmation */}
        <div className="mx-auto mt-8 max-w-xl rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            Account Email for Model Activation
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={Boolean(user?.email)}
              placeholder="Enter your registered GuruAI email..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {user?.email ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> Signed In
              </span>
            ) : (
              <Link href="/login" className="shrink-0 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-slate-700">
                Sign In
              </Link>
            )}
          </div>
          {error && (
            <p className="mt-2 text-xs font-medium text-rose-400">{error}</p>
          )}
        </div>

        {/* Plans Grid */}
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {PLANS.map((plan, idx) => {
            const isPopular = idx === 1;
            const isLoading = loadingPlan === plan.planId;
            return (
              <div
                key={plan.planId}
                className={`relative flex flex-col justify-between rounded-3xl border p-6 transition ${
                  isPopular
                    ? 'border-indigo-500/60 bg-gradient-to-b from-indigo-950/50 to-slate-900/90 shadow-2xl shadow-indigo-500/10'
                    : 'border-slate-800 bg-slate-900/75'
                }`}
              >
                {isPopular && (
                  <span className="absolute -top-3 right-6 rounded-full bg-gradient-to-r from-sky-500 to-indigo-600 px-3 py-0.5 text-[11px] font-bold text-white">
                    MOST POPULAR
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-sky-300">
                      <Cpu className="h-3.5 w-3.5" /> {plan.planId}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">{plan.durationDays} Days</span>
                  </div>

                  <h2 className="mt-4 text-xl font-bold text-white">{plan.name}</h2>

                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-4xl font-black text-white">₹{plan.priceInr.toLocaleString('en-IN')}</span>
                    <span className="text-xs text-slate-400">/ {plan.durationDays} days</span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                    <div>
                      <span className="block text-slate-400">Context Window</span>
                      <strong className="text-sky-300">{(plan.contextLimit / 1000).toFixed(0)}K Tokens</strong>
                    </div>
                    <div>
                      <span className="block text-slate-400">Daily Limit</span>
                      <strong className="text-emerald-300">{plan.dailyMessages} Chats / 24h</strong>
                    </div>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={Boolean(loadingPlan)}
                  onClick={() => handleBuy(plan)}
                  className={`mt-7 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold transition ${
                    isPopular
                      ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white hover:opacity-95'
                      : 'bg-slate-800 text-white hover:bg-slate-700'
                  } disabled:opacity-60`}
                >
                  <Zap className="h-4 w-4" />
                  <span>{isLoading ? 'Creating Secure Order...' : 'Buy Now'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
