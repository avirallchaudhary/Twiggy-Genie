import { NextResponse } from "next/server";
import { z } from "zod";
import { runAgentTurn, type AgentEvent } from "@/lib/agent";
import { getAuthenticatedUser } from "@/lib/auth";
import { viewCart } from "@/lib/cart";

const chatSchema = z.object({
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

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, payload: unknown) => {
        controller.enqueue(encoder.encode(formatSse(event, payload)));
      };

      const emit = (ev: AgentEvent) => {
        send(ev.type, ev);
      };

      try {
        const reply = await runAgentTurn(user, parsed.data.messages, emit);

        // Stream reply in short word chunks so the UI renders tokens live.
        const chunks = reply.match(/\S+\s*/g) ?? [reply];
        for (const chunk of chunks) {
          send("token", { type: "token", text: chunk });
        }

        const cartState = await viewCart(user);
        send("cart", {
          cart: cartState.cart,
          warning: cartState.warning ?? null,
        });
        send("done", { ok: true });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Something went wrong.";
        send("error", { error: message });
      } finally {
        controller.close();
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
