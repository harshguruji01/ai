import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { extractClientIp, generateGuestKeyHash } from '@/lib/security';
import { chatRequestSchema } from '@/lib/validation';
import { checkAndReserveAllowance, refundUsageAllowance } from '@/lib/rate-limit';
import { streamNvidiaTextChatWithContinuations, isImageIntent } from '@/lib/ai/nvidia';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PaymentRepository } from '@/lib/payment/repository';
import { normalizeModelId } from '@/lib/payment/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request) {
  let reserved = false;
  let userId = null;
  let guestKeyHash = null;

  try {
    // 1. Parse & Validate Input Body
    const jsonBody = await request.json();
    const parseResult = chatRequestSchema.safeParse(jsonBody);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: parseResult.error.format(),
        },
        { status: 400 }
      );
    }

    const { prompt, conversationId, messages, fingerprint, isImageMode, language, model, imageBase64 } = parseResult.data;

    // 2. Identify Authenticated Session
    const authState = await getAuthenticatedUser(request);
    const isLoggedIn = authState.isLoggedIn;
    userId = authState.userId;
    const userEmail = (authState.user?.email || '').toLowerCase().trim();

    // 3. Client Signals & Guest Privacy Hash
    const clientIp = extractClientIp(request);
    const userAgent = request.headers.get('user-agent') || '';
    guestKeyHash = isLoggedIn ? null : generateGuestKeyHash(clientIp, fingerprint, userAgent);

    // 4. Guest Image Restriction Gating
    const wantsImage = isImageMode || isImageIntent(prompt);
    if ((wantsImage || imageBase64) && !isLoggedIn) {
      return NextResponse.json(
        {
          error: 'Authentication Required',
          requiresLogin: true,
          message: imageBase64
            ? 'Sign in to attach images or files to your chat.'
            : 'AI Image Generation is available to signed-in users. Log in to unlock image creation.',
        },
        { status: 403 }
      );
    }

    // 4b. Strict Server-Side Access Gating for 3-Model Architecture (API.txt)
    const rawModel = String(model || 'guru-flash-1.1').toLowerCase().trim();
    const targetModel = normalizeModelId(rawModel);

    if (targetModel === 'guru-flash-1.2' && !isLoggedIn) {
      return NextResponse.json(
        { error: 'Authentication Required', requiresLogin: true, message: 'Sign in to use Guru-Flash 1.2.' },
        { status: 401 }
      );
    }

    if (targetModel === 'guru-flash-1.2' && !process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: 'Model Unavailable', message: 'Guru-Flash 1.2 is not configured right now.' },
        { status: 503 }
      );
    }

    // Ali baba (₹399) & Signature (₹999): Paid Premium Models (non-overlapping tiers)
    const PREMIUM_MODELS = ['ali-baba', 'signature'];
    if (PREMIUM_MODELS.includes(targetModel)) {
      const activeEntitlements = await PaymentRepository.getUserActiveEntitlements(userId, userEmail);

      let isAllowed = false;
      for (const ent of activeEntitlements) {
        if (Array.isArray(ent.allowed_models) && ent.allowed_models.includes(targetModel)) {
          isAllowed = true;
          break;
        }
      }

      if (!isAllowed) {
        const modelDisplayNames = {
          'ali-baba': 'Ali baba (₹399 Pro Reasoning)',
          'signature': 'Signature (₹999 Flagship Ultra)',
        };
        const displayName = modelDisplayNames[targetModel] || targetModel;

        return NextResponse.json(
          {
            error: 'Payment Required',
            requiresPayment: true,
            model: targetModel,
            message: `${displayName} requires an active verified UPI subscription. Upgrade via UPI (9839780675@fam) to unlock instant access.`,
            upgradeUrl: `/buy_plans?plan=${encodeURIComponent(targetModel)}`,
          },
          { status: 402 }
        );
      }
    }

    // 5. Concurrency-Safe Atomic Rate Limit Reservation
    // Guru-Flash 1 text chat is unlimited for all users per API.txt; rate-limit applies to image/premium bursts.
    let reservation = { allowed: true, currentCount: 1, remainingAllowance: 999, maxRequests: 999, resetInSeconds: 0 };
    if (targetModel !== 'guru-flash-1.1' || wantsImage) {
      try {
        reservation = await checkAndReserveAllowance({
          userId,
          guestKeyHash,
          isGuest: !isLoggedIn,
        });
        reserved = reservation.allowed;
      } catch (dbError) {
        console.warn('Rate limit reservation fallback:', dbError?.message || dbError);
        reservation = { allowed: true, currentCount: 1, remainingAllowance: 10, maxRequests: 10, resetInSeconds: 0 };
        reserved = false;
      }
    }

    if (!reservation.allowed) {
      const resetHours = Math.floor(reservation.resetInSeconds / 3600);
      const resetMins = Math.ceil((reservation.resetInSeconds % 3600) / 60);

      return NextResponse.json(
        {
          error: 'Rate Limit Exhausted',
          isLoggedIn,
          currentCount: reservation.currentCount,
          maxRequests: reservation.maxRequests,
          remainingAllowance: 0,
          resetInSeconds: reservation.resetInSeconds,
          windowExpiresAt: reservation.windowExpiresAt,
          message: isLoggedIn
            ? `You have reached your limit of ${reservation.maxRequests || 20} requests. Upgrade your plan at https://webguruji.online/contact.html for higher context and unlimited usage, or wait ${resetHours}h ${resetMins}m.`
            : `Guest limit of 8 requests reached. Please log in at webguruji.online for 20 requests and image generation, or upgrade your plan.`,
          upgradeUrl: 'https://webguruji.online/contact.html?subject=ai_upgrade',
        },
        { status: 429 }
      );
    }

    // 6. Ensure Conversation exists for Logged-In User
    let activeConversationId = conversationId;
    if (isLoggedIn && userId) {
      if (!activeConversationId) {
        // Derive clean title from first 40 characters of user prompt
        const titleSnippet = prompt.replace(/\s+/g, ' ').slice(0, 40);
        const { data: convData, error: convError } = await supabaseAdmin
          .from('conversations')
          .insert({
            user_id: userId,
            title: titleSnippet || 'New Chat',
          })
          .select()
          .single();

        if (!convError && convData) {
          activeConversationId = convData.id;
        }
      }

      // Persist User Message
      if (activeConversationId) {
        await supabaseAdmin.from('chat_messages').insert({
          conversation_id: activeConversationId,
          user_id: userId,
          role: 'user',
          content: prompt,
          message_type: 'text',
          status: 'completed',
        });
      }
    }

    // 7. Request Streaming AI Response from NVIDIA NIM
    const formattedMessages = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    let userContent = prompt;
    if (imageBase64) {
      userContent = [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageBase64 } }
      ];
    }

    if (
      formattedMessages.length === 0 ||
      formattedMessages[formattedMessages.length - 1].content !== prompt
    ) {
      formattedMessages.push({ role: 'user', content: userContent });
    }

    let nvidiaStream;
    try {
      const continuationLimit = targetModel === 'guru-flash-1' ? 2 : 1;
      nvidiaStream = await streamNvidiaTextChatWithContinuations({
        messages: formattedMessages,
        language,
        modelId: targetModel,
        signal: request.signal,
        maxContinuations: continuationLimit,
      });
    } catch (aiErr) {
      // Refund reserved allowance on upstream provider failure
      await refundUsageAllowance({ userId, guestKeyHash });
      reserved = false;
      console.error('NVIDIA Text Chat Error:', aiErr);
      return NextResponse.json(
        { error: aiErr.message || 'Upstream AI provider error' },
        { status: 502 }
      );
    }

    // 8. Stream Response to Client while Buffering for Database Persistence
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let accumulatedContent = '';
    let accumulatedReasoning = '';
    let streamBuffer = '';

    const transformStream = new TransformStream({
      async transform(chunk, controller) {
        streamBuffer += decoder.decode(chunk, { stream: true });
        const lines = streamBuffer.split(/\r?\n/);
        streamBuffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (trimmed.startsWith('data: ')) {
            try {
              const parsed = JSON.parse(trimmed.slice(6));
              const delta = parsed.choices?.[0]?.delta || {};
              const reasoning = delta.reasoning_content || '';
              const token = delta.content || '';

              if (reasoning) {
                accumulatedReasoning += reasoning;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      reasoning,
                      conversationId: activeConversationId,
                    })}\n\n`
                  )
                );
              }

              if (token) {
                accumulatedContent += token;
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      token,
                      conversationId: activeConversationId,
                    })}\n\n`
                  )
                );
              }
            } catch (e) {
              // Ignore non-json chunk lines
            }
          }
        }
      },
      async flush(controller) {
        // Flush any remaining buffer line
        if (streamBuffer.trim().startsWith('data: ')) {
          try {
            const parsed = JSON.parse(streamBuffer.trim().slice(6));
            const delta = parsed.choices?.[0]?.delta || {};
            const token = delta.content || '';
            if (token) {
              accumulatedContent += token;
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    token,
                    conversationId: activeConversationId,
                  })}\n\n`
                )
              );
            }
          } catch(e) {}
        }

        // Send final metadata event with usage and complete content
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              done: true,
              conversationId: activeConversationId,
              remainingAllowance: reservation.remainingAllowance,
              maxRequests: reservation.maxRequests,
            })}\n\n`
          )
        );

        // Persist final assistant response with thinking block for logged-in user
        const finalContent = accumulatedReasoning.trim()
          ? `<think>\n${accumulatedReasoning.trim()}\n</think>\n\n${accumulatedContent}`
          : accumulatedContent;

        if (isLoggedIn && userId && activeConversationId && finalContent.trim()) {
          try {
            await supabaseAdmin.from('chat_messages').insert({
              conversation_id: activeConversationId,
              user_id: userId,
              role: 'assistant',
              content: finalContent,
              message_type: 'text',
              status: 'completed',
              model: process.env.NVIDIA_TEXT_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b',
            });

            // Update conversation updated_at
            await supabaseAdmin
              .from('conversations')
              .update({ updated_at: new Date().toISOString() })
              .eq('id', activeConversationId);
          } catch (dbSaveErr) {
            console.error('Failed to save completed assistant message:', dbSaveErr);
          }
        }
      },
    });

    return new Response(nvidiaStream.pipeThrough(transformStream), {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-visitor-id, x-requested-with',
      },
    });
  } catch (error) {
    console.error('API /api/chat Unhandled Exception:', error);
    if (reserved) {
      await refundUsageAllowance({ userId, guestKeyHash });
    }
    return NextResponse.json(
      { error: error.message || 'An unexpected server error occurred.' },
      {
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-visitor-id, x-requested-with',
        },
      }
    );
  }
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-visitor-id, x-requested-with',
      'Access-Control-Max-Age': '86400',
    },
  });
}
