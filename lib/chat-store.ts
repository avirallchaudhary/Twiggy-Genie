import crypto from "node:crypto";
import type { Pool } from "pg";
import { getPool } from "./store.ts";

export interface StoredChatTrace {
  tool: string;
  summary: string;
  ok: boolean;
}

export interface StoredChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  traces?: StoredChatTrace[];
  restaurants?: unknown[];
  dishes?: unknown[];
  menuHeader?: unknown;
  createdAt: string;
}

export interface StoredConversation {
  id: string;
  userId: string;
  title: string;
  updatedAt: string;
  messages: StoredChatMessage[];
}

const globalForChat = globalThis as typeof globalThis & {
  __twiggyChatStore?: Map<string, StoredConversation>;
  __twiggyChatTablesReady?: boolean;
};

function getMemChats(): Map<string, StoredConversation> {
  if (!globalForChat.__twiggyChatStore) {
    globalForChat.__twiggyChatStore = new Map();
  }
  return globalForChat.__twiggyChatStore;
}

async function ensureChatTables(pool: Pool): Promise<void> {
  if (globalForChat.__twiggyChatTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'New conversation',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_chat_conversations_user_id ON chat_conversations(user_id);
    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      traces_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      cards_json JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_id ON chat_messages(conversation_id);
  `);
  globalForChat.__twiggyChatTablesReady = true;
}

export async function listUserConversations(
  userId: string
): Promise<StoredConversation[]> {
  const pool = getPool();
  if (!pool) {
    return Array.from(getMemChats().values())
      .filter((c) => c.userId === userId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  await ensureChatTables(pool);
  const cRes = await pool.query(
    `SELECT * FROM chat_conversations WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 20`,
    [userId]
  );
  if (cRes.rows.length === 0) return [];

  const convIds = cRes.rows.map((r: Record<string, unknown>) => String(r.id));
  const mRes = await pool.query(
    `SELECT * FROM chat_messages WHERE user_id = $1 AND conversation_id = ANY($2) ORDER BY created_at ASC`,
    [userId, convIds]
  );

  const byConv = new Map<string, StoredChatMessage[]>();
  for (const row of mRes.rows as Array<Record<string, unknown>>) {
    const cid = String(row.conversation_id);
    const list = byConv.get(cid) ?? [];
    const cards = (row.cards_json ?? {}) as {
      restaurants?: unknown[];
      dishes?: unknown[];
      menuHeader?: unknown;
    };
    list.push({
      id: String(row.id),
      role: String(row.role) as "user" | "assistant",
      content: String(row.content),
      traces: Array.isArray(row.traces_json)
        ? (row.traces_json as StoredChatTrace[])
        : [],
      restaurants: cards.restaurants,
      dishes: cards.dishes,
      menuHeader: cards.menuHeader,
      createdAt: new Date(String(row.created_at)).toISOString(),
    });
    byConv.set(cid, list);
  }

  return (cRes.rows as Array<Record<string, unknown>>).map((r) => {
    const id = String(r.id);
    return {
      id,
      userId: String(r.user_id),
      title: String(r.title),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
      messages: byConv.get(id) ?? [],
    };
  });
}

export async function appendChatMessage(
  userId: string,
  conversationId: string,
  title: string,
  message: Omit<StoredChatMessage, "id" | "createdAt">
): Promise<{ ok: true; message: StoredChatMessage } | { ok: false; error: string }> {
  const now = new Date().toISOString();
  const msg: StoredChatMessage = {
    id: `msg_${crypto.randomUUID()}`,
    createdAt: now,
    ...message,
  };

  const pool = getPool();
  if (!pool) {
    const mem = getMemChats();
    const existing = mem.get(conversationId);
    if (existing && existing.userId !== userId) {
      return { ok: false, error: "Forbidden conversation access." };
    }
    if (!existing) {
      mem.set(conversationId, {
        id: conversationId,
        userId,
        title: title.slice(0, 60) || "New conversation",
        updatedAt: now,
        messages: [msg],
      });
    } else {
      existing.updatedAt = now;
      if (existing.title === "New conversation" && title.trim()) {
        existing.title = title.slice(0, 60);
      }
      existing.messages.push(msg);
    }
    return { ok: true, message: msg };
  }

  await ensureChatTables(pool);
  const existing = await pool.query(
    `SELECT user_id FROM chat_conversations WHERE id = $1 LIMIT 1`,
    [conversationId]
  );
  if (
    existing.rows.length > 0 &&
    String((existing.rows[0] as Record<string, unknown>).user_id) !== userId
  ) {
    return { ok: false, error: "Forbidden conversation access." };
  }

  if (existing.rows.length === 0) {
    await pool.query(
      `INSERT INTO chat_conversations (id, user_id, title, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $4)`,
      [conversationId, userId, title.slice(0, 60) || "New conversation", now]
    );
  } else {
    await pool.query(
      `UPDATE chat_conversations SET updated_at = $1 WHERE id = $2 AND user_id = $3`,
      [now, conversationId, userId]
    );
  }

  const cardsPayload =
    msg.restaurants || msg.dishes || msg.menuHeader
      ? {
          restaurants: msg.restaurants,
          dishes: msg.dishes,
          menuHeader: msg.menuHeader,
        }
      : null;

  await pool.query(
    `INSERT INTO chat_messages (id, conversation_id, user_id, role, content, traces_json, cards_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)`,
    [
      msg.id,
      conversationId,
      userId,
      msg.role,
      msg.content,
      JSON.stringify(msg.traces ?? []),
      cardsPayload ? JSON.stringify(cardsPayload) : null,
      now,
    ]
  );

  return { ok: true, message: msg };
}
