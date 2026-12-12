/**
 * HarshGuruJi AI (GuruAI) - Trusted Server-Side Model & Pricing Configuration
 * Single source of truth for 3-model tiers and UPI checkout amounts.
 */

export const UPI_MERCHANT_VPA = process.env.UPI_MERCHANT_VPA || '9839780675@fam';

export const GURU_MODELS = [
  {
    id: 'guru-flash-1.1',
    name: 'Guru-Flash 1.1',
    badge: 'Free • Everyone',
    shortDesc: 'Fast everyday AI for study, coding, writing & daily tasks',
    tier: 'free',
    priceInr: 0,
    maxTokens: 16384,
    thinking: true,
    unlockedByDefault: true,
  },
  {
    id: 'guru-flash-1.2',
    name: 'Guru-Flash 1.2',
    badge: 'Sign in required',
    shortDesc: 'Additional everyday model for signed-in users',
    tier: 'member',
    priceInr: 0,
    maxTokens: 8192,
    thinking: false,
    unlockedByDefault: false,
  },
  {
    id: 'ali-baba',
    name: 'Ali baba',
    badge: '₹399 / mo',
    shortDesc: 'Deep reasoning engine (16K budget) for complex logic & coding',
    tier: 'ali-baba',
    priceInr: 399,
    maxTokens: 16384,
    thinking: true,
    unlockedByDefault: false,
  },
  {
    id: 'signature',
    name: 'Signature',
    badge: '₹999 / mo',
    shortDesc: 'Flagship Ultra 550B intelligence for research & architecture',
    tier: 'signature',
    priceInr: 999,
    maxTokens: 16384,
    thinking: true,
    unlockedByDefault: false,
  },
];

export const GURU_PLANS = {
  'ali-baba': {
    planId: 'ali-baba',
    name: 'Ali baba (Pro Reasoning)',
    tier: 2,
    priceInr: 399,
    priceUsd: 5,
    currency: 'INR',
    contextLimit: 64000,
    dailyMessages: 250,
    durationDays: 30,
    // Unlocks Model 1 (Guru-Flash 1) + Model 2 (Ali baba). Does NOT unlock Signature.
    allowedModels: ['guru-flash-1.1', 'guru-flash-1.2', 'ali-baba', 'guru-flash-1.3'],
    features: [
      'Unlocks Ali baba (30B-A3B Reasoning Engine)',
      'Includes Guru-Flash 1 Unlimited Access',
      '16,384 Token Reasoning Budget & Output',
      'Priority Streaming & Multi-Turn Context',
      'Instant UPI Auto-Activation'
    ]
  },
  'signature': {
    planId: 'signature',
    name: 'Signature (Flagship Ultra)',
    tier: 3,
    priceInr: 999,
    priceUsd: 15,
    currency: 'INR',
    contextLimit: 256000,
    dailyMessages: 500,
    durationDays: 30,
    // Unlocks Model 1 (Guru-Flash 1) + Model 3 (Signature). Does NOT unlock Ali baba.
    allowedModels: ['guru-flash-1.1', 'guru-flash-1.2', 'signature', 'guru-argon-1.4', 'guru-argon-1.5'],
    features: [
      'Unlocks Signature (Ultra 550B Flagship Engine)',
      'Includes Guru-Flash 1 Unlimited Access',
      '16,384 Max Output Tokens with Deep Thinking',
      'Research, System Architecture & Code Mastery',
      'VIP Priority GPU Inference & Instant UPI Activation'
    ]
  },
};

/**
 * Normalize legacy or alias model IDs to canonical 3-model IDs.
 * @param {string} modelId
 * @returns {'guru-flash-1' | 'ali-baba' | 'signature'}
 */
export function normalizeModelId(modelId) {
  const m = String(modelId || '').toLowerCase().trim();
  if (m === 'guru-flash-1' || m === 'guru-flash-1.1') return 'guru-flash-1.1';
  if (m === 'guru-flash-1.2') return 'guru-flash-1.2';
  if (m === 'ali-baba' || m === 'alibaba' || m === 'guru-flash-1.3') return 'ali-baba';
  if (m === 'signature' || m === 'guru-argon-1.4' || m === 'guru-argon-1.5' || m === 'guru-flash-1.4' || m === 'guru-flash-1.5') return 'signature';
  return 'guru-flash-1';
}

/**
 * Validate and retrieve trusted plan details
 * @param {string} planId
 * @returns {object|null}
 */
export function getPlanDetails(planId) {
  if (!planId) return null;
  const normalized = planId.toLowerCase().trim();
  if (GURU_PLANS[normalized]) return GURU_PLANS[normalized];

  // Backward-compatible alias lookups
  if (normalized.includes('signature') || normalized.includes('1.5') || normalized.includes('1.4') || normalized.includes('grandmaster') || normalized.includes('scholar')) {
    return GURU_PLANS['signature'];
  }
  if (normalized.includes('ali') || normalized.includes('1.3') || normalized.includes('starter') || normalized.includes('pro')) {
    return GURU_PLANS['ali-baba'];
  }

  return null;
}
