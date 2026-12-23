"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { Cart, Order, UserProfile } from "@/lib/types";
import { AppHeader } from "./AppHeader";
import { CartPanel } from "./CartPanel";
import { MarkdownText } from "./MarkdownText";
import {
  ResultCards,
  type DishCardItem,
  type MenuHeaderInfo,
  type RestaurantCardItem,
} from "./ResultCards";
import { CardShimmerGrid } from "./ui/CardShimmer";

interface ToolTraceItem {
  tool: string;
  summary: string;
  ok: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  traces?: ToolTraceItem[];
  restaurants?: RestaurantCardItem[];
  dishes?: DishCardItem[];
  menuHeader?: MenuHeaderInfo;
}

interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const UNIVERSAL_PROMPTS = [
  "Find something delicious for me.",
  "Show me the best-rated food nearby.",
  "Find vegetarian meals.",
  "I want something spicy.",
  "Find food within my budget.",
  "Help me choose today's lunch.",
  "Find Jain-friendly dishes.",
  "Repeat my previous order.",
];

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-[#F26B21]"
          animate={{ y: [0, -4, 0] }}
          transition={{
            duration: 0.6,
            repeat: Infinity,
            ease: "easeOut",
            delay: i * 0.12,
          }}
        />
      ))}
    </span>
  );
}

export function GenieWorkspace() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [city, setCity] = useState("Bengaluru");
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>([
    { id: "t_1", title: "New conversation", messages: [] },
  ]);
  const [activeThreadId, setActiveThreadId] = useState("t_1");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [cart, setCart] = useState<Cart | null>(null);
  const [cartWarning, setCartWarning] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [expandedCardMsgs, setExpandedCardMsgs] = useState<
    Record<string, boolean>
  >({});
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(
    null
  );

  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(getSpeechCtor()),
    () => false
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const msgCounterRef = useRef(0);
  const latestReplyRef = useRef<HTMLDivElement | null>(null);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const messages = activeThread?.messages ?? [];

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshCart = useCallback(async () => {
    const res = await fetch("/api/cart");
    if (!res.ok) return;
    const json = (await res.json()) as {
      cart?: Cart;
      warning?: string | null;
    };
    if (json.cart) setCart(json.cart);
    setCartWarning(json.warning ?? null);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/profile");
        if (res.ok) {
          const json = (await res.json()) as { user?: UserProfile };
          if (json.user) {
            setUser(json.user);
            setCity(json.user.city);
            await refreshCart();
          }
        }
      } finally {
        setLoadingAuth(false);
      }
    })();
  }, [refreshCart]);

  useEffect(() => {
    latestReplyRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [messages.length]);

  const updateActiveMessages = (
    updater: (prev: ChatMessage[]) => ChatMessage[]
  ) => {
    setThreads((prevThreads) =>
      prevThreads.map((t) => {
        if (t.id !== activeThreadId) return t;
        const nextMsgs = updater(t.messages);
        const firstUser = nextMsgs.find((m) => m.role === "user");
        return {
          ...t,
          title: firstUser
            ? firstUser.content.slice(0, 32)
            : "New conversation",
          messages: nextMsgs,
        };
      })
    );
  };

  const speakIfVoice = (usedVoice: boolean, text: string) => {
    if (!usedVoice || typeof window === "undefined" || !window.speechSynthesis) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    window.speechSynthesis.speak(utterance);
  };

  const sendMessage = async (text: string, usedVoice = false) => {
    const trimmed = text.trim();
    if (!trimmed || sending || !user) return;

    msgCounterRef.current += 1;
    const seq = msgCounterRef.current;
    const userMsg: ChatMessage = {
      id: `u_${seq}`,
      role: "user",
      content: trimmed,
    };
    const assistantId = `a_${seq}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      traces: [],
    };

    const history = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    updateActiveMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setSending(true);

    let fullReply = "";

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      if (!res.ok || !res.body) {
        showToast("Could not reach Genie. Please try again.", true);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          const lines = block.split("\n");
          const eventLine = lines.find((l) => l.startsWith("event:"));
          const dataLine = lines.find((l) => l.startsWith("data:"));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(6).trim();
          const payload = JSON.parse(dataLine.slice(5).trim()) as {
            mode?: "gemini" | "demo";
            tool?: string;
            summary?: string;
            ok?: boolean;
            data?: Record<string, unknown>;
            text?: string;
            cart?: Cart;
            warning?: string | null;
            error?: string;
          };

          if (eventName === "mode" && payload.mode === "demo") {
            setDemoMode(true);
          } else if (eventName === "tool_result") {
            updateActiveMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      traces: [
                        ...(m.traces ?? []),
                        {
                          tool: payload.tool ?? "tool",
                          summary: payload.summary ?? "",
                          ok: Boolean(payload.ok),
                        },
                      ],
                    }
                  : m
              )
            );
          } else if (eventName === "cards" && payload.data) {
            const restaurants = payload.data.restaurants as
              | RestaurantCardItem[]
              | undefined;
            const dishes = payload.data.dishes as DishCardItem[] | undefined;
            const menuHeader =
              typeof payload.data.restaurant_name === "string"
                ? {
                    name: payload.data.restaurant_name,
                    cuisine:
                      typeof payload.data.cuisine === "string"
                        ? payload.data.cuisine
                        : undefined,
                    rating:
                      typeof payload.data.rating === "number"
                        ? payload.data.rating
                        : undefined,
                    eta_minutes:
                      typeof payload.data.eta_minutes === "number"
                        ? payload.data.eta_minutes
                        : undefined,
                    is_open:
                      typeof payload.data.is_open === "boolean"
                        ? payload.data.is_open
                        : undefined,
                  }
                : undefined;

            updateActiveMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? payload.tool === "get_menu" || dishes
                    ? {
                        ...m,
                        restaurants: undefined,
                        dishes: dishes ?? m.dishes,
                        menuHeader: menuHeader ?? m.menuHeader,
                      }
                    : {
                        ...m,
                        restaurants: restaurants ?? m.restaurants,
                        dishes: undefined,
                        menuHeader: undefined,
                      }
                  : m
              )
            );
          } else if (eventName === "token" && payload.text) {
            fullReply += payload.text;
            updateActiveMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + payload.text }
                  : m
              )
            );
          } else if (eventName === "cart") {
            if (payload.cart) setCart(payload.cart);
            setCartWarning(payload.warning ?? null);
          } else if (eventName === "error" && payload.error) {
            showToast(payload.error, true);
          }
        }
      }

      if (fullReply) {
        speakIfVoice(usedVoice, fullReply);
      }
      latestReplyRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      setSending(false);
    }
  };

  const handleAddDish = async (dish: DishCardItem): Promise<boolean> => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", dishId: dish.id, quantity: 1 }),
    });
    const json = (await res.json()) as {
      cart?: Cart;
      warning?: string | null;
      error?: string;
    };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not add dish.", true);
      return false;
    }
    setCart(json.cart);
    setCartWarning(json.warning ?? null);
    showToast(`Added ${dish.name} to cart.`);
    return true;
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", dishId, quantity }),
    });
    const json = (await res.json()) as {
      cart?: Cart;
      warning?: string | null;
      error?: string;
    };
    if (!res.ok || !json.cart) {
      showToast(json.error ?? "Could not update cart.", true);
      return;
    }
    setCart(json.cart);
    setCartWarning(json.warning ?? null);
  };

  const handleClearCart = async () => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear" }),
    });
    const json = (await res.json()) as { cart?: Cart };
    if (json.cart) setCart(json.cart);
    setCartWarning(null);
  };

  const handleMicClick = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() ?? "";
      if (!transcript) {
        showToast("No speech detected. Try speaking again.", true);
        return;
      }
      void sendMessage(transcript, true);
    };
    rec.onerror = (event) => {
      setListening(false);
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        showToast(
          "Microphone permission denied. Allow mic access in your browser.",
          true
        );
      } else if (event.error === "no-speech") {
        showToast("No speech detected. Please try again.", true);
      } else {
        showToast("Voice input could not start. Check your microphone.", true);
      }
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      showToast("Voice input could not start.", true);
    }
  };

  const startNewThread = () => {
    const id = `t_${threads.length + 1}`;
    setThreads((prev) => [
      { id, title: "New conversation", messages: [] },
      ...prev,
    ]);
    setActiveThreadId(id);
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen flex-col overflow-hidden bg-[#FAF7F2] text-[#202020]">
        <AppHeader
          user={user}
          city={city}
          cartCount={cartCount}
          cartTotal={cart?.subtotal ?? 0}
          onCityChange={(newCity, updatedUser) => {
            setCity(newCity);
            if (updatedUser) setUser(updatedUser);
          }}
        />

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`fixed top-20 right-4 z-50 max-w-sm rounded-xl px-4 py-2.5 text-xs font-medium text-white shadow-lg ${
                toast.isError ? "bg-[#D64545]" : "bg-[#202020]"
              }`}
            >
              {toast.msg}
            </motion.div>
          )}
        </AnimatePresence>

        {demoMode && (
          <div className="shrink-0 border-b border-stone-200 bg-white px-4 py-1 text-center text-xs text-[#747474]">
            Genie is running in guided assistant mode.
          </div>
        )}

        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-4 overflow-hidden p-3 sm:p-4">
          <aside className="hidden w-60 shrink-0 flex-col rounded-xl border border-stone-200 bg-white p-3 shadow-2xs xl:flex">
            <button
              type="button"
              onClick={startNewThread}
              className="min-h-[42px] w-full rounded-xl bg-[#202020] px-3 text-xs font-bold text-white hover:bg-stone-800"
            >
              + New conversation
            </button>

            <p className="mt-4 px-1 text-[11px] font-bold uppercase tracking-wider text-[#747474]">
              Conversations
            </p>
            <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
              {threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveThreadId(t.id)}
                  className={`w-full truncate rounded-lg px-2.5 py-2 text-left text-xs font-medium ${
                    t.id === activeThreadId
                      ? "bg-orange-50 font-semibold text-[#F26B21]"
                      : "text-[#202020] hover:bg-[#FAF7F2]"
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>

            {user && (
              <div className="mt-3 rounded-lg bg-[#FAF7F2] p-2.5 text-[11px] text-[#747474]">
                <p className="font-semibold text-[#202020]">Active profile</p>
                <p className="mt-0.5">
                  {user.city} · {user.diet} · ₹{user.budget}
                </p>
              </div>
            )}
          </aside>

          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xs">
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {!loadingAuth && !user ? (
                <div className="mx-auto my-8 max-w-md rounded-2xl border border-stone-200 bg-[#FAF7F2] p-6 text-center">
                  <h1 className="text-lg font-bold text-[#202020]">
                    Sign in to chat with Genie
                  </h1>
                  <p className="mt-1.5 text-xs text-[#747474]">
                    Genie uses your saved city, dietary rules, and allergen list
                    to keep every order safe.
                  </p>
                  <Link
                    href="/account?next=/genie"
                    className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white hover:bg-[#dc5b16]"
                  >
                    Sign in or Create Account
                  </Link>
                </div>
              ) : messages.length === 0 ? (
                <div className="mx-auto max-w-2xl py-4">
                  <h1 className="text-xl font-bold text-[#202020]">
                    Try asking Genie
                  </h1>
                  <p className="mt-1 text-xs text-[#747474]">
                    Ordering for {user?.city ?? city} · {user?.diet ?? "veg"}{" "}
                    diet
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {UNIVERSAL_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="min-h-[44px] rounded-xl border border-stone-200 bg-[#FAF7F2] px-3.5 py-2.5 text-left text-xs font-medium text-[#202020] transition-colors hover:border-[#F26B21] hover:bg-orange-50/40"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === "assistant" && idx === messages.length - 1;
                const isLastThinking =
                  isLastAssistant && sending && !msg.content;
                const latestCardMsg = [...messages]
                  .reverse()
                  .find((m) => (m.restaurants?.length ?? 0) > 0 || (m.dishes?.length ?? 0) > 0);
                const hasCards =
                  (msg.restaurants?.length ?? 0) > 0 ||
                  (msg.dishes?.length ?? 0) > 0;
                const isLatestCardTurn = latestCardMsg?.id === msg.id;
                const isExpanded =
                  isLatestCardTurn || Boolean(expandedCardMsgs[msg.id]);

                return (
                  <motion.div
                    key={msg.id}
                    ref={isLastAssistant ? latestReplyRef : undefined}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm sm:max-w-[80%] ${
                        msg.role === "user"
                          ? "bg-[#202020] text-white"
                          : "border border-stone-200 bg-[#FAF7F2] text-[#202020]"
                      }`}
                    >
                      {msg.content ? (
                        msg.role === "assistant" ? (
                          <MarkdownText content={msg.content} />
                        ) : (
                          msg.content
                        )
                      ) : isLastThinking ? (
                        <TypingDots />
                      ) : (
                        ""
                      )}
                    </div>

                    {msg.traces &&
                      msg.traces.length > 0 &&
                      (idx === messages.length - 1 || Boolean(expandedCardMsgs[msg.id])) && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.traces.map((t, tIdx) => (
                            <span
                              key={`${msg.id}-t-${tIdx}`}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                t.ok
                                  ? "border border-stone-200 bg-white text-[#747474]"
                                  : "border border-red-200 bg-red-50 text-[#D64545]"
                              }`}
                            >
                              {t.summary}
                            </span>
                          ))}
                        </div>
                      )}

                    {isLastThinking && !msg.restaurants && !msg.dishes && (
                      <div className="w-full">
                        <CardShimmerGrid count={3} />
                      </div>
                    )}

                    {hasCards && (
                      <div className="w-full">
                        {!isLatestCardTurn && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCardMsgs((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="mt-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#747474] hover:border-[#F26B21] hover:text-[#F26B21]"
                          >
                            {isExpanded
                              ? "Hide previous results"
                              : `Show previous results (${
                                  msg.dishes?.length
                                    ? `${msg.dishes.length} dishes`
                                    : `${msg.restaurants?.length ?? 0} restaurants`
                                })`}
                          </button>
                        )}
                        {isExpanded && (
                          <ResultCards
                            restaurants={msg.restaurants}
                            dishes={msg.dishes}
                            menuHeader={msg.menuHeader}
                            cart={cart}
                            userBudget={user?.budget ?? 500}
                            onSelectRestaurant={(r) =>
                              void sendMessage(`Show menu for ${r.name} (${r.id})`)
                            }
                            onAddDish={handleAddDish}
                            onUpdateQty={handleUpdateQty}
                          />
                        )}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex shrink-0 items-center gap-2 border-t border-stone-200 bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  user
                    ? "Ask Genie in English or Hinglish..."
                    : "Sign in to chat with Genie..."
                }
                disabled={!user || sending}
                className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-[#FAF7F2] px-3.5 text-sm text-[#202020] placeholder:text-[#747474] focus:border-[#F26B21] focus:bg-white focus:outline-none disabled:opacity-60"
              />

              {voiceSupported && user && (
                <button
                  type="button"
                  onClick={handleMicClick}
                  aria-label={listening ? "Stop voice input" : "Start voice input"}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                    listening
                      ? "border-[#D64545] bg-red-50 text-[#D64545]"
                      : "border-stone-300 bg-white text-[#202020]"
                  }`}
                >
                  {listening ? "Stop" : "Mic"}
                </button>
              )}

              <button
                type="submit"
                disabled={!user || sending || !input.trim()}
                className="min-h-[44px] rounded-xl bg-[#F26B21] px-4 text-sm font-bold text-white hover:bg-[#dc5b16] disabled:opacity-50"
              >
                {sending ? "..." : "Send"}
              </button>
            </form>
          </main>

          <CartPanel
            cart={cart}
            warning={cartWarning}
            activeOrder={activeOrder}
            mobileOpen={mobileCartOpen}
            onCloseMobile={() => setMobileCartOpen(false)}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onOrderPlaced={(order) => {
              setActiveOrder(order);
              void refreshCart();
            }}
            onOrderUpdated={(order) => setActiveOrder(order)}
            onToast={showToast}
          />
        </div>
      </div>
    </MotionConfig>
  );
}
