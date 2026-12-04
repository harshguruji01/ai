'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, CheckCircle2, ArrowRight, Sparkles, Lock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { GURU_PLANS } from '@/lib/payment/pricing';

const PLANS = Object.values(GURU_PLANS);

export default function PlanDetailsPage() {
  const [supabase] = useState(() => createClient());
  const [userEmail, setUserEmail] = useState(null);
  const [unlockedModels, setUnlockedModels] = useState(['guru-flash-1.1']);
  const [entitlements, setEntitlements] = useState([]);

  useEffect(() => {
    let mounted = true;
    async function loadStatus() {
      try {
        const { data } = await supabase.auth.getUser();
        const email = data?.user?.email || null;
        if (mounted) setUserEmail(email);

        const url = email ? `/api/payment/status?email=${encodeURIComponent(email)}` : '/api/payment/status';
        const res = await fetch(url);
        if (res.ok) {
          const json = await res.json();
          if (mounted && json.success) {
            setUnlockedModels(json.unlockedModels || ['guru-flash-1.1']);
            setEntitlements(json.entitlements || []);
          }
        }
      } catch {}
    }
    loadStatus();
    return () => { mounted = false; };
  }, [supabase]);

  return (
    <div className="min-h-screen bg-[#070911] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070911]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg text-white">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>GuruAI Plans</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/buy_plans" className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 font-semibold text-white">
              Buy Plans
            </Link>
            <Link href="/dashboard" className="rounded-xl border border-slate-700 px-3.5 py-2 text-slate-300 hover:text-white">
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-extrabold text-white sm:text-4xl">Plan &amp; Model Specifications</h1>
            <p className="mt-2 text-sm text-slate-400">
              Compare GuruAI model tiers, context windows, daily limits, and your current account entitlements.
            </p>
          </div>
          <Link href="/buy_plans" className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400">
            <span>Upgrade Now</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Active Entitlements Banner */}
        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Your Account Entitlements</span>
              </div>
              <p className="mt-1 text-sm text-slate-300">
                {userEmail ? `Signed in as ${userEmail}` : 'Not signed in — showing default guest access.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {unlockedModels.map((m) => (
                <span key={m} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  ✓ {m}
                </span>
              ))}
            </div>
          </div>
          {entitlements.length > 0 && (
            <div className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
              Active Plans: {entitlements.map((e) => `${e.plan_id} (expires ${e.expires_at ? new Date(e.expires_at).toLocaleDateString() : 'never'})`).join(' • ')}
            </div>
          )}
        </section>

        {/* Detailed Comparison Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/80">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/80 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-4">Plan &amp; Model</th>
                <th className="px-5 py-4">Price</th>
                <th className="px-5 py-4">Context Limit</th>
                <th className="px-5 py-4">Daily Chats</th>
                <th className="px-5 py-4">Validity</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {PLANS.map((plan) => {
                const isUnlocked = unlockedModels.includes(plan.planId);
                return (
                  <tr key={plan.planId} className="hover:bg-slate-800/30">
                    <td className="px-5 py-4">
                      <div className="font-bold text-white">{plan.name}</div>
                      <div className="text-xs text-slate-400">{plan.features[0]}</div>
                    </td>
                    <td className="px-5 py-4 font-bold text-amber-300">₹{plan.priceInr.toLocaleString('en-IN')}</td>
                    <td className="px-5 py-4 text-sky-300">{plan.contextLimit.toLocaleString()} tokens</td>
                    <td className="px-5 py-4">{plan.dailyMessages} / 24h</td>
                    <td className="px-5 py-4">{plan.durationDays} days</td>
                    <td className="px-5 py-4">
                      {isUnlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" /> Unlocked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                          <Lock className="h-3.5 w-3.5" /> Locked
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Link href="/buy_plans" className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500">
                        {isUnlocked ? 'Extend' : 'Purchase'}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
