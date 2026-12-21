"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Cart, Order, UserProfile } from "@/lib/types";
import { CartPanel } from "./CartPanel";
import { HeaderBar } from "./HeaderBar";
import { ProfileModal } from "./ProfileModal";
import {
  ResultCards,
  type DishCardItem,
  type RestaurantCardItem,
} from "./ResultCards";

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

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const STARTER_CHIPS = [
  "Bengaluru me veg biryani dhundho",
  "Something light under 300",
  "Mera usual order repeat karo",
];

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function GenieChat() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [cart, setCart] = useState<Cart | null>(null);
  const [cartWarning, setCartWarning] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(getSpeechCtor()),
    () => false
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const msgCounterRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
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
            await refreshCart();
          }
        }
      } finally {
        setLoadingAuth(false);
      }
    })();
  }, [refreshCart]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleDemoLogin = async () => {
    const res = await fetch("/api/auth/demo", { method: "POST" });
    const json = (await res.json()) as { user?: UserProfile };
    if (res.ok && json.user) {
      setUser(json.user);
      await refreshCart();
      showToast("Demo session started (veg, Bengaluru, Rs 500).");
    }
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
    if (!trimmed || sending) return;

    if (!user) {
      setProfileOpen(true);
      return;
    }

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

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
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
        showToast("Could not reach Genie. Please try again.");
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
            setMessages((prev) =>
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
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      restaurants: restaurants ?? m.restaurants,
                      dishes: dishes ?? m.dishes,
                    }
                  : m
              )
            );
          } else if (eventName === "token" && payload.text) {
            fullReply += payload.text;
            setMessages((prev) =>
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
            showToast(payload.error);
          }
        }
      }

      if (fullReply) {
        speakIfVoice(usedVoice, fullReply);
      }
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
      showToast(json.error ?? "Could not add dish.");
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
      showToast(json.error ?? "Could not update cart.");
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
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) {
        void sendMessage(transcript, true);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-zinc-900">
      <HeaderBar
        user={user}
        cartCount={cartCount}
        demoMode={demoMode}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenCart={() => setMobileCartOpen(true)}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className="fixed top-16 right-4 z-50 max-w-sm rounded-lg border border-zinc-200 bg-[#131921] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {demoMode && (
        <div className="shrink-0 border-b border-zinc-200 bg-zinc-100 px-4 py-1.5 text-center text-xs text-zinc-700">
          Demo mode: basic commands work. Add a Gemini key for full chat.
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-4 overflow-hidden bg-zinc-100 p-3 sm:p-4">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xs">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {!loadingAuth && !user && (
              <div className="mx-auto my-8 max-w-md rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-center">
                <h1 className="text-lg font-bold text-zinc-900">
                  Order food by talking to Genie
                </h1>
                <p className="mt-1.5 text-sm text-zinc-600">
                  Start a one-click guest session or sign in to save your diet
                  and allergen preferences.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleDemoLogin}
                    className="min-h-[44px] flex-1 rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600"
                  >
                    Try Demo (1-click)
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setProfileOpen(true)}
                    className="min-h-[44px] flex-1 rounded-md border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-100"
                  >
                    Log in / Sign up
                  </motion.button>
                </div>
              </div>
            )}

            {user && messages.length === 0 && (
              <div className="py-6">
                <p className="text-sm font-medium text-zinc-700">
                  Ask Genie in English or Hinglish:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STARTER_CHIPS.map((chip) => (
                    <motion.button
                      key={chip}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => void sendMessage(chip)}
                      className="min-h-[44px] rounded-full border border-zinc-300 bg-zinc-50 px-4 text-xs font-medium text-zinc-800 hover:border-orange-500 hover:bg-orange-50"
                    >
                      {chip}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-sm sm:max-w-[80%] ${
                    msg.role === "user"
                      ? "bg-[#131921] text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-900"
                  }`}
                >
                  {msg.content || (msg.role === "assistant" && sending ? "..." : "")}
                </div>

                {msg.traces && msg.traces.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {msg.traces.map((t, idx) => (
                      <motion.span
                        key={`${msg.id}-t-${idx}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={
                          t.ok
                            ? { opacity: 1, y: 0 }
                            : { opacity: 1, y: 0, x: [0, -3, 3, 0] }
                        }
                        transition={{ duration: 0.25, ease: "easeOut" }}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          t.ok
                            ? "border border-zinc-200 bg-white text-zinc-600"
                            : "border border-red-200 bg-red-50 text-red-700"
                        }`}
                      >
                        {t.summary}
                      </motion.span>
                    ))}
                  </div>
                )}

                {(msg.restaurants || msg.dishes) && (
                  <div className="w-full">
                    <ResultCards
                      restaurants={msg.restaurants}
                      dishes={msg.dishes}
                      onSelectRestaurant={(r) =>
                        void sendMessage(`Show menu for ${r.name} (${r.id})`)
                      }
                      onAddDish={handleAddDish}
                    />
                  </div>
                )}
              </motion.div>
            ))}

            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="sticky bottom-0 flex items-center gap-2 border-t border-zinc-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                user
                  ? "Type in English or Hinglish..."
                  : "Start demo or sign in to chat..."
              }
              disabled={!user || sending}
              className="min-h-[44px] flex-1 rounded-md border border-zinc-300 px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:outline-none disabled:bg-zinc-50"
            />

            {voiceSupported && user && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleMicClick}
                aria-label={listening ? "Stop voice input" : "Start voice input"}
                className={`min-h-[44px] min-w-[44px] rounded-md border px-3 text-xs font-semibold ${
                  listening
                    ? "border-red-500 bg-red-50 text-red-600"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {listening ? "Stop" : "Mic"}
              </motion.button>
            )}

            <motion.button
              type="submit"
              disabled={!user || sending || !input.trim()}
              whileTap={{ scale: 0.97 }}
              className="min-h-[44px] rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
            >
              {sending ? "..." : "Send"}
            </motion.button>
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

      {profileOpen && (
        <ProfileModal
          user={user}
          onClose={() => setProfileOpen(false)}
          onUserUpdated={(updated) => {
            setUser(updated);
            void refreshCart();
          }}
          onDemoLogin={handleDemoLogin}
        />
      )}
    </div>
  );
}
