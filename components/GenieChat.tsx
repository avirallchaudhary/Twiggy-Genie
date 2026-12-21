"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { Cart, Order, UserProfile } from "@/lib/types";
import { CartPanel } from "./CartPanel";
import { CategoryRow } from "./CategoryRow";
import { FeaturedSection } from "./FeaturedSection";
import { HeaderBar } from "./HeaderBar";
import { HeroSection } from "./HeroSection";
import { MobileBottomNav } from "./MobileBottomNav";
import { ProfileModal } from "./ProfileModal";
import { PromoBanners } from "./PromoBanners";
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

interface FlyingDish {
  id: string;
  name: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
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
          className="h-1.5 w-1.5 rounded-full bg-orange-500"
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

function CheckDrawIcon({ ok }: { ok: boolean }) {
  if (!ok) {
    return (
      <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 text-green-600" fill="none">
      <motion.path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
      />
    </svg>
  );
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
  const [mobileTab, setMobileTab] = useState<"order" | "genie">("order");
  const [featuredRestaurants, setFeaturedRestaurants] = useState<
    RestaurantCardItem[]
  >([]);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(
    null
  );
  const [flyingDish, setFlyingDish] = useState<FlyingDish | null>(null);

  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(getSpeechCtor()),
    () => false
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const msgCounterRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestReplyRef = useRef<HTMLDivElement | null>(null);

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
            await refreshCart();
          }
        }
      } finally {
        setLoadingAuth(false);
      }
    })();
  }, [refreshCart]);

  useEffect(() => {
    const city = user?.city ?? "Bengaluru";
    fetch(`/api/restaurants?city=${encodeURIComponent(city)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { restaurants?: RestaurantCardItem[] } | null) => {
        if (json?.restaurants) setFeaturedRestaurants(json.restaurants);
      })
      .catch(() => {});
  }, [user?.city]);

  useEffect(() => {
    latestReplyRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [messages.length]);

  const handleDemoLogin = async (): Promise<UserProfile | null> => {
    const res = await fetch("/api/auth/demo", { method: "POST" });
    const json = (await res.json()) as { user?: UserProfile };
    if (res.ok && json.user) {
      setUser(json.user);
      await refreshCart();
      showToast("Demo session started (veg, Bengaluru, Rs 500).");
      return json.user;
    }
    return null;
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

    let activeUser = user;
    if (!activeUser) {
      activeUser = await handleDemoLogin();
      if (!activeUser) {
        setProfileOpen(true);
        return;
      }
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
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      restaurants: restaurants ?? m.restaurants,
                      dishes: dishes ?? m.dishes,
                      menuHeader: menuHeader ?? m.menuHeader,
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
            showToast(payload.error, true);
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

  const triggerFlyToCart = (dishName: string, sourceRect?: DOMRect) => {
    if (!sourceRect || typeof document === "undefined") return;
    const desktopTarget = document
      .getElementById("desktop-cart-target")
      ?.getBoundingClientRect();
    const mobileTarget = document
      .getElementById("header-cart-badge")
      ?.getBoundingClientRect();
    const targetRect =
      desktopTarget && desktopTarget.width > 0 ? desktopTarget : mobileTarget;
    if (!targetRect) return;

    const id = `fly_${Date.now()}`;
    setFlyingDish({
      id,
      name: dishName,
      startX: sourceRect.left + sourceRect.width / 2,
      startY: sourceRect.top,
      endX: targetRect.left + targetRect.width / 2,
      endY: targetRect.top + targetRect.height / 2,
    });
    setTimeout(() => setFlyingDish(null), 360);
  };

  const handleAddDish = async (
    dish: DishCardItem,
    sourceRect?: DOMRect
  ): Promise<boolean> => {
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
    triggerFlyToCart(dish.name, sourceRect);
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
  const cartTotal = cart?.subtotal ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-screen flex-col overflow-hidden bg-[#fcfaf7] text-stone-900">
        <HeaderBar
          user={user}
          cartCount={cartCount}
          cartTotal={cartTotal}
          demoMode={demoMode}
          onOpenProfile={() => setProfileOpen(true)}
          onOpenCart={() => setMobileCartOpen(true)}
          onFocusChat={() => inputRef.current?.focus()}
          onHeaderSearch={(q) => void sendMessage(q)}
        />

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className={`fixed top-16 right-4 z-50 max-w-sm rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
                toast.isError
                  ? "border-red-300 bg-red-600 text-white"
                  : "border-zinc-700 bg-[#131921] text-white"
              }`}
            >
              {toast.msg}
            </motion.div>
          )}
        </AnimatePresence>

        {flyingDish && (
          <motion.div
            key={flyingDish.id}
            initial={{
              x: flyingDish.startX,
              y: flyingDish.startY,
              scale: 1,
              opacity: 0.95,
            }}
            animate={{
              x: flyingDish.endX,
              y: [flyingDish.startY, Math.min(flyingDish.startY, flyingDish.endY) - 48, flyingDish.endY],
              scale: 0.35,
              opacity: 0.2,
            }}
            transition={{ duration: 0.34, ease: "easeOut" }}
            className="pointer-events-none fixed top-0 left-0 z-50 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500 px-3 py-1 text-xs font-bold text-white shadow-md"
          >
            {flyingDish.name}
          </motion.div>
        )}

        {demoMode && (
          <div className="shrink-0 border-b border-zinc-200 bg-zinc-100 px-4 py-1 text-center text-xs text-zinc-700">
            Demo mode: basic commands work. Add a Gemini key for full chat.
          </div>
        )}

        <HeroSection onSelectPrompt={(p) => void sendMessage(p)} />
        <PromoBanners />
        <CategoryRow
          activeFilter={activeFilter}
          onSelectCategory={(q) => void sendMessage(q)}
          onToggleFilter={(id, q) => {
            setActiveFilter((prev) => (prev === id ? null : id));
            void sendMessage(q);
          }}
        />

        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-4 overflow-hidden bg-[#f6f3ee] p-3 pb-16 sm:p-4 lg:pb-4">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs">
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {messages.length === 0 && (
                <FeaturedSection
                  city={user?.city ?? "Bengaluru"}
                  restaurants={featuredRestaurants}
                  onSelectRestaurant={(r) => {
                    setMobileTab("genie");
                    void sendMessage(`Show menu for ${r.name} (${r.id})`);
                  }}
                  onSelectCollection={(q) => {
                    setMobileTab("genie");
                    void sendMessage(q);
                  }}
                />
              )}
              {!loadingAuth && !user && (
                <div className="mx-auto my-4 max-w-md rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-center">
                  <h2 className="text-base font-bold text-zinc-900">
                    Start ordering with Genie
                  </h2>
                  <p className="mt-1 text-xs text-zinc-600">
                    Try a 1-click guest session or sign in to save your diet and
                    allergens.
                  </p>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => void handleDemoLogin()}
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

              {messages.map((msg, msgIdx) => {
                const isLastAssistant =
                  msg.role === "assistant" && msgIdx === messages.length - 1;
                const isLastThinking =
                  isLastAssistant && sending && !msg.content;

                return (
                  <motion.div
                    key={msg.id}
                    ref={isLastAssistant ? latestReplyRef : undefined}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 380, damping: 28 }}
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
                      {msg.content ? (
                        msg.content
                      ) : isLastThinking ? (
                        <TypingDots />
                      ) : (
                        ""
                      )}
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
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              t.ok
                                ? "border border-zinc-200 bg-white text-zinc-600"
                                : "border border-red-200 bg-red-50 text-red-700"
                            }`}
                          >
                            <CheckDrawIcon ok={t.ok} />
                            <span>{t.summary}</span>
                          </motion.span>
                        ))}
                      </div>
                    )}

                    {isLastThinking && !msg.restaurants && !msg.dishes && (
                      <div className="w-full">
                        <CardShimmerGrid count={3} />
                      </div>
                    )}

                    {(msg.restaurants || msg.dishes) && (
                      <div className="w-full">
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
              className="sticky bottom-0 flex items-center gap-2 border-t border-zinc-200 bg-white p-3"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type in English or Hinglish..."
                disabled={sending}
                className="min-h-[44px] flex-1 rounded-md border border-zinc-300 px-3 text-sm text-zinc-900 transition-shadow placeholder:text-zinc-400 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 focus:outline-none disabled:bg-zinc-50"
              />

              {voiceSupported && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  animate={listening ? { scale: [1, 1.06, 1] } : { scale: 1 }}
                  transition={
                    listening
                      ? { duration: 1, repeat: Infinity, ease: "easeInOut" }
                      : { duration: 0.14 }
                  }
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
                disabled={sending || !input.trim()}
                whileTap={{ scale: 0.97 }}
                className="flex min-h-[44px] min-w-[72px] items-center justify-center rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
              >
                {sending ? (
                  <motion.span
                    aria-label="Sending"
                    className="h-4 w-4 rounded-full border-2 border-white border-t-transparent"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
                  />
                ) : (
                  "Send"
                )}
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

        {cartCount > 0 && !mobileCartOpen && (
          <div className="fixed inset-x-0 bottom-[52px] z-20 border-t border-zinc-200 bg-white px-4 py-2 shadow-md lg:hidden">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => setMobileCartOpen(true)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-orange-500 px-4 text-sm font-bold text-white shadow-xs"
            >
              <span>
                {cartCount} {cartCount === 1 ? "item" : "items"} · Rs {cartTotal}
              </span>
              <span>View cart ›</span>
            </motion.button>
          </div>
        )}

        <MobileBottomNav
          activeTab={mobileTab}
          cartCount={cartCount}
          onSelectTab={(tab) => {
            setMobileTab(tab);
            if (tab === "genie") {
              inputRef.current?.focus();
            }
          }}
          onOpenCart={() => setMobileCartOpen(true)}
        />

        {profileOpen && (
          <ProfileModal
            user={user}
            onClose={() => setProfileOpen(false)}
            onUserUpdated={(updated) => {
              setUser(updated);
              void refreshCart();
            }}
            onDemoLogin={async () => {
              await handleDemoLogin();
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}
