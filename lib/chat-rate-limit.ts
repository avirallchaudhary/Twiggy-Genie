import { consumeRateLimit } from "./rate-limit.ts";

export const CHAT_RATE_LIMIT = {
  maxAttempts: 20,
  windowMs: 5 * 60 * 1000,
} as const;

export type ChatRateLimitCheck =
  | { ok: true }
  | { ok: false; status: 429; error: string; retryAfterSeconds: number }
  | { ok: false; status: 503; error: string };

/**
 * Enforces per-user chat rate limiting once per POST /api/chat request before
 * streaming starts, keeping demo and normal user quotas strictly isolated.
 */
export async function checkChatRateLimit(
  userId: string,
  nowMs = Date.now()
): Promise<ChatRateLimitCheck> {
  try {
    const limit = await consumeRateLimit(
      `chat:user:${userId}`,
      CHAT_RATE_LIMIT.maxAttempts,
      CHAT_RATE_LIMIT.windowMs,
      nowMs
    );
    if (!limit.allowed) {
      return {
        ok: false,
        status: 429,
        retryAfterSeconds: limit.retryAfterSeconds,
        error: `Too many chat messages. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Chat service is temporarily unavailable. Please try again.",
    };
  }
}
