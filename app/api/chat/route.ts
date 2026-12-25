import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runAgentTurn, type AgentEvent } from "@/lib/agent";
import { getAuthenticatedUser } from "@/lib/auth";
import { viewCart } from "@/lib/cart";
import { checkChatRateLimit } from "@/lib/chat-rate-limit";
import {
  appendChatMessage,
  type StoredChatTrace,
} from "@/lib/chat-store";

const chatSchema = z.object({
  conversationId: z.string().min(1).max(120).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      })
    )
    .min(1)
    .max(40),
});

function formatSse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid chat request." },
      { status: 400 }
    );
  }

  const rateCheck = await checkChatRateLimit(user.id);
  if (!rateCheck.ok) {
    return NextResponse.json(
      { error: rateCheck.error },
      {
        status: rateCheck.status,
        headers:
          rateCheck.status === 429
            ? { "Retry-After": String(rateCheck.retryAfterSeconds) }
            : undefined,
      }
    );
  }

  const convId =
    parsed.data.conversationId?.trim() || `conv_${crypto.randomUUID()}`;
  const lastUserMsg =
    [...parsed.data.messages].reverse().find((m) => m.role === "user")
      ?.content ?? "";
  const title = parsed.data.messages[0]?.content.slice(0, 60) || "New conversation";

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let streamClosed = false;
      const onAbort = () => {
        streamClosed = true;
      };
      request.signal.addEventListener("abort", onAbort, { once: true });

      const send = (event: string, payload: unknown) => {
        if (streamClosed || request.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(formatSse(event, payload)));
        } catch {
          streamClosed = true;
        }
      };

      const saveUserPromise = lastUserMsg
        ? appendChatMessage(user.id, convId, title, {
            role: "user",
            content: lastUserMsg,
          })
        : Promise.resolve({ ok: true as const });

      const traces: StoredChatTrace[] = [];
      let restaurants: unknown[] | undefined;
      let dishes: unknown[] | undefined;
      let menuHeader: unknown;
      let streamedTokens = false;

      const emit = (ev: AgentEvent) => {
        if (ev.type === "token" && ev.text) {
          streamedTokens = true;
        } else if (ev.type === "tool_result") {
          traces.push({
            tool: ev.tool ?? "tool",
            summary: ev.summary ?? "",
            ok: Boolean(ev.ok),
          });
        } else if (ev.type === "cards" && ev.data) {
          if (Array.isArray(ev.data.restaurants)) {
            restaurants = ev.data.restaurants;
            dishes = undefined;
            menuHeader = undefined;
          }
          if (Array.isArray(ev.data.dishes)) {
            dishes = ev.data.dishes;
            restaurants = undefined;
          }
          if (typeof ev.data.restaurant_name === "string") {
            menuHeader = {
              name: ev.data.restaurant_name,
              cuisine: ev.data.cuisine,
              rating: ev.data.rating,
              eta_minutes: ev.data.eta_minutes,
              is_open: ev.data.is_open,
            };
          }
        }
        send(ev.type, ev);
      };

      try {
        const [savedUser, reply] = await Promise.all([
          saveUserPromise,
          runAgentTurn(user, parsed.data.messages, emit),
        ]);
        if (!savedUser.ok) {
          send("error", { error: savedUser.error });
          return;
        }

        if (!streamedTokens && reply) {
          const chunks = reply.match(/\S+\s*/g) ?? [reply];
          for (const chunk of chunks) {
            send("token", { type: "token", text: chunk });
          }
        }

        const [savedAssistant, cartState] = await Promise.all([
          appendChatMessage(user.id, convId, title, {
            role: "assistant",
            content: reply,
            traces,
            restaurants,
            dishes,
            menuHeader,
          }),
          viewCart(user),
        ]);
        if (!savedAssistant.ok) {
          send("error", { error: "Could not save assistant message." });
        }

        send("cart", {
          cart: cartState.cart,
          warning: cartState.warning ?? null,
        });
        send("done", { ok: true, conversationId: convId });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Something went wrong.";
        send("error", { error: message });
      } finally {
        request.signal.removeEventListener("abort", onAbort);
        if (!streamClosed) {
          streamClosed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed by client disconnect.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
