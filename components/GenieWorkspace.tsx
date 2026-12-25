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
import type { Cart, DietType, Order, UserProfile } from "@/lib/types";
import {
  combineSpeechTranscript,
  createVoiceSilenceController,
  type VoiceSilenceController,
} from "@/lib/voice";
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
  error?: string;
  retryPrompt?: string;
  traces?: ToolTraceItem[];
  restaurants?: RestaurantCardItem[];
  dishes?: DishCardItem[];
  menuHeader?: MenuHeaderInfo;
  appliedMaxPrice?: number;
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
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const BIRYANI_CITIES = new Set(["mumbai", "hyderabad", "chennai"]);

function getSuggestionChipsForCity(
  cityName: string
): Array<{ label: string; prompt: string }> {
  const thirdChip = BIRYANI_CITIES.has(cityName.trim().toLowerCase())
    ? { label: "Spicy biryani", prompt: "Spicy biryani" }
    : { label: "Masala dosa", prompt: "Masala dosa dikhao" };

  return [
    { label: "₹300 ke andar veg", prompt: "Mujhe ₹300 ke andar veg khana chahiye" },
    { label: "Jain khana", prompt: "Jain khana dikhao" },
    thirdChip,
    {
      label: "Try in Hinglish",
      prompt: "Hinglish me baat karein — mujhe kuch accha veg khana suggest karo",
    },
  ];
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const CONTEXT_CHIPS: Array<{ label: string; prompt: string }> = [
  { label: "Make it cheaper", prompt: "Make it cheaper — show lower-priced options" },
  { label: "Less spicy", prompt: "Show less spicy options" },
  { label: "Add it", prompt: "Add the first safe option to my cart" },
  { label: "Try in Hinglish", prompt: "Hinglish me baat karein" },
];

const DIET_LABELS: Record<DietType, string> = {
  veg: "vegetarian",
  nonveg: "non-vegetarian",
  jain: "Jain",
  eggetarian: "eggetarian",
};

function detectDietSwitchRequest(
  text: string,
  currentDiet: DietType
): { targetDiet: DietType; label: string } | null {
  const m =
    /\b(?:switch|change)\s+(?:(?:my\s+)?diet\s+)?to\s+(veg|vegetarian|non-?veg|non-?vegetarian|jain|eggetarian)\b/i.exec(
      text
    );
  if (!m) return null;
  const raw = m[1].toLowerCase().replace(/-/g, "");
  const targetDiet: DietType =
    raw === "nonveg" || raw === "nonvegetarian"
      ? "nonveg"
      : raw === "jain"
        ? "jain"
        : raw === "eggetarian"
          ? "eggetarian"
          : "veg";
  if (targetDiet === currentDiet) return null;
  return { targetDiet, label: DIET_LABELS[targetDiet] };
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-[#7C3AED]"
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
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>([
    { id: "t_1", title: "New conversation", messages: [] },
  ]);
  const [activeThreadId, setActiveThreadId] = useState("t_1");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const chatAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [cart, setCart] = useState<Cart | null>(null);
  const [cartWarning, setCartWarning] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [expandedCardMsgs, setExpandedCardMsgs] = useState<
    Record<string, boolean>
  >({});
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(
    null
  );
  const [pendingDietSwitch, setPendingDietSwitch] = useState<{
    targetDiet: DietType;
    label: string;
    originalText: string;
  } | null>(null);
  const [dietSwitchBusy, setDietSwitchBusy] = useState(false);
  const pendingQueryRef = useRef<string | null>(null);

  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(getSpeechCtor()),
    () => false
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const silenceCtrlRef = useRef<VoiceSilenceController | null>(null);
  const finalTranscriptRef = useRef("");
  const latestVoiceTextRef = useRef("");
  const voiceActiveRef = useRef(false);
  const userCancelledRef = useRef(false);
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});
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

  const refreshChatHistory = useCallback(async () => {
    const res = await fetch("/api/chat/history");
    if (!res.ok) return;
    const json = (await res.json()) as {
      conversations?: Array<{
        id: string;
        title: string;
        messages: ChatMessage[];
      }>;
    };
    const loaded = json.conversations ?? [];
    if (loaded.length > 0) {
      setThreads(
        loaded.map((c) => ({
          id: c.id,
          title: c.title || "New conversation",
          messages: c.messages ?? [],
        }))
      );
      setActiveThreadId(loaded[0].id);
    } else {
      const freshId = `conv_${crypto.randomUUID()}`;
      setThreads((prev) => {
        if (prev.some((t) => t.messages.length > 0)) {
          return prev;
        }
        return [{ id: freshId, title: "New conversation", messages: [] }];
      });
      setActiveThreadId((curr) => (curr === "t_1" ? freshId : curr));
    }
  }, []);

  const handleDemoLogin = async () => {
    setDemoError(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        if (res.status === 403) {
          setDemoEnabled(false);
        }
        setDemoError(json.error ?? "Judge demo access is not available right now.");
        return;
      }
      setCity(json.user.city);
      await Promise.all([refreshCart(), refreshChatHistory()]);
      setUser(json.user);
      showToast("Signed in as demo user.");
    } catch {
      setDemoError("Network error while starting demo session.");
    } finally {
      setDemoLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("q")?.trim();
      if (q) {
        pendingQueryRef.current = q;
      }
    }
    (async () => {
      try {
        const [sRes] = await Promise.all([
          fetch("/api/session"),
        ]);
        if (sRes.ok) {
          const json = (await sRes.json()) as {
            user?: UserProfile | null;
            cart?: Cart | null;
            demoEnabled?: boolean;
          };
          if (typeof json.demoEnabled === "boolean") {
            setDemoEnabled(json.demoEnabled);
          }
          if (json.user) {
            setUser(json.user);
            setCity(json.user.city);
            if (json.cart) setCart(json.cart);
            await refreshChatHistory();
          }
        }
      } finally {
        setLoadingAuth(false);
      }
    })();
  }, [refreshCart, refreshChatHistory]);

  useEffect(() => {
    latestReplyRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [messages.length]);

  const updateActiveMessages = (
    updater: (prev: ChatMessage[]) => ChatMessage[],
    threadId = activeThreadId
  ) => {
    setThreads((prevThreads) =>
      prevThreads.map((t) => {
        if (t.id !== threadId) return t;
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

  const sendMessage = async (
    text: string,
    bypassDietGuard = false,
    retryAssistantId?: string
  ) => {
    const trimmed = text.trim();
    if (!trimmed || sendingRef.current || !user) return;
    if (!bypassDietGuard && !retryAssistantId) {
      const dietReq = detectDietSwitchRequest(trimmed, user.diet);
      if (dietReq) {
        setPendingDietSwitch({
          targetDiet: dietReq.targetDiet,
          label: dietReq.label,
          originalText: trimmed,
        });
        return;
      }
    }
    sendingRef.current = true;
    silenceCtrlRef.current?.markSubmitted();
    voiceActiveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if recognition already ended.
      }
    }

    const convId =
      activeThreadId === "t_1" ? `conv_${crypto.randomUUID()}` : activeThreadId;
    if (convId !== activeThreadId) {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThreadId ? { ...t, id: convId } : t))
      );
      setActiveThreadId(convId);
    }

    let assistantId = retryAssistantId ?? "";
    let history: Array<{ role: "user" | "assistant"; content: string }>;

    if (retryAssistantId) {
      const retryIdx = messages.findIndex((m) => m.id === retryAssistantId);
      history = (retryIdx >= 0 ? messages.slice(0, retryIdx) : messages).map(
        (m) => ({
          role: m.role,
          content: m.content,
        })
      );
      updateActiveMessages(
        (prev) =>
          prev.map((m) =>
            m.id === retryAssistantId
              ? {
                  ...m,
                  content: "",
                  error: undefined,
                  retryPrompt: undefined,
                  traces: [],
                  restaurants: undefined,
                  dishes: undefined,
                }
              : m
          ),
        convId
      );
    } else {
      msgCounterRef.current += 1;
      const seq = msgCounterRef.current;
      const userMsg: ChatMessage = {
        id: `u_${seq}`,
        role: "user",
        content: trimmed,
      };
      assistantId = `a_${seq}`;
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        traces: [],
      };
      history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));
      updateActiveMessages((prev) => [...prev, userMsg, assistantMsg], convId);
      setInput("");
    }

    setSending(true);

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30000);

    const markAssistantError = (errText: string) => {
      updateActiveMessages(
        (prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, error: errText, retryPrompt: trimmed }
              : m
          ),
        convId
      );
      showToast(errText, true);
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          conversationId: convId,
        }),
      });

      if (!res.ok || !res.body) {
        let errText = "Could not reach Genie. Please try again.";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errText = errJson.error;
        } catch {
          // Keep generic error message when body is non-JSON.
        }
        markAssistantError(errText);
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
          let payload: {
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
          try {
            payload = JSON.parse(dataLine.slice(5).trim()) as typeof payload;
          } catch {
            continue;
          }

          if (eventName === "mode" && payload.mode === "demo") {
            setDemoMode(true);
          } else if (eventName === "tool_result") {
            if (
              payload.ok &&
              payload.data &&
              typeof payload.data === "object" &&
              "cart" in payload.data &&
              payload.data.cart
            ) {
              setCart(payload.data.cart as Cart);
              if ("warning" in payload.data) {
                setCartWarning(
                  (payload.data.warning as string | null | undefined) ?? null
                );
              }
            }
            updateActiveMessages(
              (prev) =>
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
                ),
              convId
            );
          } else if (eventName === "cards" && payload.data) {
            const restaurants = payload.data.restaurants as
              | RestaurantCardItem[]
              | undefined;
            const dishes = payload.data.dishes as DishCardItem[] | undefined;
            const appliedMaxPrice =
              typeof payload.data.applied_max_price === "number"
                ? payload.data.applied_max_price
                : undefined;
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
                    maxPrice: appliedMaxPrice,
                  }
                : undefined;

            updateActiveMessages(
              (prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? payload.tool === "get_menu" || dishes
                      ? {
                          ...m,
                          restaurants: undefined,
                          dishes: dishes ?? [],
                          menuHeader,
                          appliedMaxPrice,
                        }
                      : {
                          ...m,
                          restaurants: restaurants ?? [],
                          dishes: undefined,
                          menuHeader: undefined,
                          appliedMaxPrice: undefined,
                        }
                    : m
                ),
              convId
            );
          } else if (eventName === "token" && payload.text) {
            updateActiveMessages(
              (prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: m.content + payload.text }
                    : m
                ),
              convId
            );
          } else if (eventName === "cart") {
            if (payload.cart) setCart(payload.cart);
            setCartWarning(payload.warning ?? null);
          } else if (eventName === "error" && payload.error) {
            markAssistantError(payload.error);
          }
        }
      }

      latestReplyRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (
        !timedOut &&
        err instanceof DOMException &&
        err.name === "AbortError"
      ) {
        return;
      }
      markAssistantError(
        timedOut
          ? "Genie timed out after 30 seconds. Please retry."
          : "Genie could not respond. Please retry."
      );
    } finally {
      clearTimeout(timeoutId);
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      sendingRef.current = false;
      setSending(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  });

  useEffect(() => {
    if (!loadingAuth && user && pendingQueryRef.current) {
      const q = pendingQueryRef.current;
      pendingQueryRef.current = null;
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", "/genie");
      }
      void sendMessageRef.current(q);
    }
  }, [loadingAuth, user]);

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
      userCancelledRef.current = true;
      voiceActiveRef.current = false;
      silenceCtrlRef.current?.cancel();
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    finalTranscriptRef.current = "";
    latestVoiceTextRef.current = "";
    userCancelledRef.current = false;
    voiceActiveRef.current = true;

    const silenceCtrl = createVoiceSilenceController((spoken) => {
      voiceActiveRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore if browser already closed recognition.
      }
      setListening(false);
      setInput("");
      void sendMessageRef.current(spoken);
    }, 1800);
    silenceCtrlRef.current = silenceCtrl;

    rec.onresult = (event) => {
      let finals = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res?.[0]?.transcript ?? "";
        if (!piece) continue;
        if (res.isFinal) {
          finals = combineSpeechTranscript(finals, piece);
        } else {
          interim = combineSpeechTranscript(interim, piece);
        }
      }
      if (finals) {
        finalTranscriptRef.current = finals;
      }
      const liveText = combineSpeechTranscript(finalTranscriptRef.current, interim);
      latestVoiceTextRef.current = liveText;
      setInput(liveText);
      if (liveText && voiceActiveRef.current && !userCancelledRef.current) {
        silenceCtrl.onSpeechActivity(liveText);
      }
    };
    rec.onspeechend = () => {
      if (
        latestVoiceTextRef.current &&
        voiceActiveRef.current &&
        !userCancelledRef.current
      ) {
        silenceCtrl.onSpeechActivity(latestVoiceTextRef.current);
      }
    };
    rec.onerror = (event) => {
      setListening(false);
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        voiceActiveRef.current = false;
        silenceCtrl.cancel();
        showToast(
          "Microphone permission denied. Allow mic access in your browser.",
          true
        );
      } else if (event.error === "no-speech") {
        if (!latestVoiceTextRef.current) {
          voiceActiveRef.current = false;
          silenceCtrl.cancel();
          showToast("No speech detected. Please try again.", true);
        }
      } else if (event.error === "aborted") {
        voiceActiveRef.current = false;
        silenceCtrl.cancel();
      } else {
        voiceActiveRef.current = false;
        silenceCtrl.cancel();
        showToast("Voice input could not start. Check your microphone.", true);
      }
    };
    rec.onend = () => {
      // Do NOT cancel silenceCtrl on natural onend; Chrome often ends recognition right after speech ends.
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      voiceActiveRef.current = false;
      silenceCtrl.cancel();
      setListening(false);
      showToast("Voice input could not start.", true);
    }
  };

  const startNewThread = () => {
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    sendingRef.current = false;
    setSending(false);
    setInput("");
    setPendingDietSwitch(null);
    setCartWarning(null);
    setMobileHistoryOpen(false);

    const current = threads.find((t) => t.id === activeThreadId) ?? threads[0];
    if (current && current.messages.length === 0) {
      return;
    }

    const id = `conv_${crypto.randomUUID()}`;
    setThreads((prev) => [
      { id, title: "New conversation", messages: [] },
      ...prev,
    ]);
    setActiveThreadId(id);
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const cartSubtotal = cart?.subtotal ?? 0;
  const userBudget = user?.budget ?? 500;
  const budgetPct = Math.min(100, Math.round((cartSubtotal / Math.max(1, userBudget)) * 100));
  const overBudgetBy = Math.max(0, cartSubtotal - userBudget);

  const handleConfirmDietSwitch = async () => {
    if (!pendingDietSwitch || !user) return;
    setDietSwitchBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diet: pendingDietSwitch.targetDiet }),
      });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        showToast(json.error ?? "Could not update diet preference.", true);
        return;
      }
      setUser(json.user);
      const nextText = pendingDietSwitch.originalText;
      setPendingDietSwitch(null);
      showToast(`Diet updated to ${pendingDietSwitch.label}.`);
      await sendMessage(nextText, true);
    } finally {
      setDietSwitchBusy(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FBF8F3] text-[#2C1810]">
        <AppHeader
          user={user}
          loadingAuth={loadingAuth}
          city={city}
          cartCount={cartCount}
          cartTotal={cartSubtotal}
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
              className={`fixed top-20 right-4 z-50 max-w-sm rounded-2xl px-4 py-2.5 text-xs font-medium text-white shadow-lg ${
                toast.isError ? "bg-[#D64545]" : "bg-[#2C1810]"
              }`}
            >
              {toast.msg}
            </motion.div>
          )}
        </AnimatePresence>

        {demoMode && (
          <div className="shrink-0 border-b border-violet-200/70 bg-violet-50/70 px-4 py-1 text-center text-xs font-medium text-[#7C3AED]">
            Genie is running in guided assistant mode.
          </div>
        )}

        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-4 overflow-hidden p-2.5 sm:p-4">
          <aside className="hidden w-64 shrink-0 flex-col rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-3 shadow-2xs xl:flex">
            <button
              type="button"
              onClick={startNewThread}
              className="min-h-[42px] w-full rounded-full bg-[#7C3AED] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#6D28D9]"
            >
              + New conversation
            </button>

            <p className="mt-4 px-1 text-[11px] font-bold uppercase tracking-wider text-[#6B5E57]">
              Conversations
            </p>
            <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
              {threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveThreadId(t.id)}
                  className={`w-full truncate rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                    t.id === activeThreadId
                      ? "bg-violet-50 font-semibold text-[#7C3AED] ring-1 ring-violet-200"
                      : "text-[#2C1810] hover:bg-[#F4EFE6]"
                  }`}
                >
                  {t.title}
                </button>
              ))}
            </div>

            {user && (
              <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-[11px] text-[#6B5E57]">
                <p className="font-bold text-[#7C3AED]">Active profile</p>
                <p className="mt-0.5 text-[#2C1810]">
                  {user.city} · {user.diet} · ₹{user.budget}
                </p>
              </div>
            )}
          </aside>

          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] shadow-2xs">
            <h1 className="sr-only">Genie AI Food Assistant</h1>
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E7DFD4]/80 bg-[#FFFDF9] px-3.5 py-2 sm:px-4">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#6B5E57] transition-colors hover:bg-[#F4EFE6] hover:text-[#EA580C] sm:min-h-[34px]"
              >
                <span aria-hidden="true">‹</span>
                <span>Back to Home</span>
              </Link>
              <div className="flex items-center gap-1.5">
                {threads.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setMobileHistoryOpen((open) => !open)}
                    aria-expanded={mobileHistoryOpen}
                    aria-label="Conversation history"
                    className="inline-flex min-h-[36px] items-center rounded-full border border-[#E7DFD4] bg-[#FBF8F3] px-2.5 text-[11px] font-semibold text-[#2C1810] transition-colors hover:border-violet-300 hover:bg-violet-50/70 xl:hidden"
                  >
                    Chats ({threads.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={startNewThread}
                  aria-label="New conversation"
                  className="inline-flex min-h-[36px] items-center rounded-full bg-[#7C3AED] px-3 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#6D28D9] xl:hidden"
                >
                  + New chat
                </button>
                <span className="hidden text-[11px] font-bold uppercase tracking-wider text-[#7C3AED] sm:inline">
                  Genie Workspace
                </span>
              </div>
            </div>
            {mobileHistoryOpen && threads.length > 1 && (
              <div className="shrink-0 border-b border-[#E7DFD4] bg-[#FBF8F3] px-3.5 py-2 xl:hidden">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6B5E57]">
                  Conversations
                </p>
                <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
                  {threads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.id);
                        setMobileHistoryOpen(false);
                      }}
                      className={`w-full truncate rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                        t.id === activeThreadId
                          ? "bg-violet-100 font-semibold text-[#7C3AED]"
                          : "bg-[#FFFDF9] text-[#2C1810] hover:bg-[#F4EFE6]"
                      }`}
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {user && (
              <div className="shrink-0 border-b border-[#E7DFD4] bg-[#FBF8F3]/90 px-3.5 py-2.5 sm:px-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 font-bold text-[#7C3AED]">
                      Genie AI
                    </span>
                    {user.email.endsWith("@demo.local") && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                        Judge Demo
                      </span>
                    )}
                    <span className="rounded-full bg-[#ECFCCB] px-2.5 py-0.5 font-semibold text-[#3F6212]">
                      Diet: {user.diet}
                    </span>
                    <span className="rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-2.5 py-0.5 font-medium text-[#2C1810]">
                      Allergens:{" "}
                      {user.allergens.length > 0
                        ? user.allergens.map((a) => a.replace(/_/g, " ")).join(", ")
                        : "None"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-bold">
                    <span
                      className={
                        overBudgetBy > 0 ? "text-[#D64545]" : "text-[#2C1810]"
                      }
                    >
                      ₹{cartSubtotal} / ₹{userBudget}
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E7DFD4]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      overBudgetBy > 0 ? "bg-[#D64545]" : "bg-[#84CC16]"
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                {overBudgetBy > 0 && (
                  <p className="mt-1.5 text-[11px] font-semibold text-[#D64545]">
                    Over budget by ₹{overBudgetBy}. Remove items or update your
                    budget before placing this order.
                  </p>
                )}
              </div>
            )}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {loadingAuth ? (
                <div className="mx-auto my-8 max-w-md space-y-3 rounded-2xl border border-stone-200 bg-[#FAF7F2] p-6">
                  <div className="mx-auto h-5 w-44 animate-pulse rounded bg-stone-200" />
                  <div className="mx-auto h-3.5 w-64 animate-pulse rounded bg-stone-200" />
                  <div className="mx-auto h-10 w-40 animate-pulse rounded-xl bg-stone-200" />
                </div>
              ) : !user ? (
                <div className="mx-auto my-8 max-w-md rounded-2xl border border-stone-200 bg-[#FAF7F2] p-6 text-center">
                  <h1 className="text-lg font-bold text-[#202020]">
                    Sign in to chat with Genie
                  </h1>
                  <p className="mt-1.5 text-xs text-[#747474]">
                    Genie uses your saved city, dietary rules, and allergen list
                    to keep every order safe.
                  </p>
                  {demoError && (
                    <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#D64545]">
                      {demoError}
                    </p>
                  )}
                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                    {demoEnabled && (
                      <button
                        type="button"
                        onClick={() => void handleDemoLogin()}
                        disabled={demoLoading}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white hover:bg-[#dc5b16] disabled:opacity-50"
                      >
                        {demoLoading ? "Starting demo..." : "Try Judge Demo"}
                      </button>
                    )}
                    <Link
                      href="/account?next=/genie"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-300 bg-white px-5 text-sm font-semibold text-[#202020] hover:border-[#F26B21]"
                    >
                      Sign in or Create Account
                    </Link>
                  </div>
                  <p className="mt-2.5 text-[11px] text-[#747474]">
                    {demoEnabled
                      ? "Judge Demo creates an isolated session with its own cart and orders."
                      : "Judge demo access is currently turned off in this environment. Sign in or create an account to chat with Genie."}
                  </p>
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

                  <div className="mt-4 flex flex-wrap gap-2">
                    {getSuggestionChipsForCity(user?.city ?? city).map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={!user || sending}
                        onClick={() => void sendMessage(chip.prompt)}
                        className="min-h-[40px] rounded-full border border-stone-200 bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#202020] transition-colors hover:border-[#F26B21] hover:bg-orange-50/60 disabled:opacity-50"
                      >
                        {chip.label}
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
                          ? "bg-[#7C3AED] text-white shadow-2xs"
                          : "border border-[#E7DFD4] bg-[#FBF8F3] text-[#2C1810]"
                      }`}
                    >
                      {msg.content ? (
                        msg.role === "assistant" ? (
                          <MarkdownText content={msg.content} />
                        ) : (
                          msg.content
                        )
                      ) : msg.error ? (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-[#D64545]">
                            {msg.error}
                          </p>
                          {msg.retryPrompt && (
                            <button
                              type="button"
                              disabled={sending}
                              onClick={() =>
                                void sendMessage(
                                  msg.retryPrompt ?? "",
                                  true,
                                  msg.id
                                )
                              }
                              className="min-h-[34px] rounded-lg bg-[#D64545] px-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              Retry
                            </button>
                          )}
                        </div>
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
                            userBudget={
                              typeof msg.appliedMaxPrice === "number"
                                ? Math.min(user?.budget ?? 500, msg.appliedMaxPrice)
                                : (user?.budget ?? 500)
                            }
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
              {pendingDietSwitch && user && (
                <div className="rounded-2xl border border-violet-300 bg-violet-50 p-4 text-xs text-[#2C1810]">
                  <p className="font-bold text-[#7C3AED]">
                    Switch to {pendingDietSwitch.label}?
                  </p>
                  <p className="mt-1 text-[#6B5E57]">
                    Your profile is currently set to {user.diet}. Confirm to
                    update your saved diet before Genie searches.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={dietSwitchBusy}
                      onClick={() => void handleConfirmDietSwitch()}
                      className="min-h-[38px] rounded-full bg-[#7C3AED] px-4 font-bold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                    >
                      {dietSwitchBusy ? "Updating..." : "Confirm switch"}
                    </button>
                    <button
                      type="button"
                      disabled={dietSwitchBusy}
                      onClick={() => setPendingDietSwitch(null)}
                      className="min-h-[38px] rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-4 font-semibold text-[#2C1810]"
                    >
                      Keep {user.diet}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {user && messages.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-[#E7DFD4]/70 bg-[#FBF8F3]/80 px-3 py-2">
                {CONTEXT_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(chip.prompt)}
                    className="min-h-[34px] shrink-0 rounded-full border border-violet-200 bg-[#FFFDF9] px-3 text-[11px] font-semibold text-[#7C3AED] transition-colors hover:bg-violet-50 disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            {user && cartCount > 0 && (
              <div className="flex shrink-0 items-center justify-between border-t border-[#E7DFD4] bg-[#FFFDF9] px-3.5 py-2 text-xs xl:hidden">
                <span className="font-bold text-[#2C1810]">
                  Cart ({cartCount}) · ₹{cartSubtotal}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileCartOpen(true)}
                  className="min-h-[36px] rounded-full bg-[#EA580C] px-3.5 font-bold text-white"
                >
                  View Cart
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex shrink-0 items-center gap-2 border-t border-[#E7DFD4] bg-[#FFFDF9] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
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
                className="min-h-[44px] flex-1 rounded-full border border-[#E7DFD4] bg-[#FBF8F3] px-4 text-sm text-[#2C1810] placeholder:text-[#6B5E57] focus:border-[#7C3AED] focus:bg-white focus:outline-none disabled:opacity-60"
              />

              {voiceSupported && user && (
                <button
                  type="button"
                  onClick={handleMicClick}
                  aria-label={listening ? "Stop voice input" : "Start voice input"}
                  title={listening ? "Listening... tap to stop" : "Speak to Genie"}
                  className={`flex h-11 w-10 shrink-0 items-center justify-center bg-transparent border-0 transition-colors ${
                    listening
                      ? "animate-pulse text-[#7C3AED]"
                      : "text-[#6B5E57] hover:text-[#2C1810]"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="22" />
                  </svg>
                </button>
              )}

              <button
                type="submit"
                disabled={!user || sending || !input.trim()}
                className="min-h-[44px] rounded-full bg-[#7C3AED] px-5 text-sm font-bold text-white transition-colors hover:bg-[#6D28D9] disabled:opacity-50"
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
