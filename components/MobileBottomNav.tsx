"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";

function SparkleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2l2.1 6.4L20.5 10.5l-6.4 2.1L12 19l-2.1-6.4L3.5 10.5l6.4-2.1L12 2zm7 14l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3z" />
    </svg>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [askInput, setAskInput] = useState("");
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target === inputRef.current) return;
      const tag = target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        if (
          !active ||
          active === inputRef.current ||
          !["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)
        ) {
          setKeyboardOpen(false);
        }
      }, 80);
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  // /genie provides its own bottom chat composer on mobile.
  if (pathname === "/genie" || keyboardOpen) {
    return null;
  }

  const handleAskGenie = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = askInput.trim();
    setAskInput("");
    if (trimmed) {
      router.push(`/genie?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    router.push("/genie");
  };

  const navItems = [
    {
      href: "/",
      label: "Home",
      active: pathname === "/",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
      ),
    },
    {
      href: "/search",
      label: "Search",
      active: pathname === "/search",
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      ),
    },
    {
      href: "/genie",
      label: "Genie",
      active: pathname === "/genie",
      isCenter: true,
      icon: <SparkleIcon className="h-6 w-6 text-[#EA580C]" />,
    },
    {
      href: "/orders",
      label: "Orders",
      active: pathname.startsWith("/orders"),
      icon: (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 3h10l2 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7l2-4Z" />
          <path d="M9 11h6M9 15h4" />
        </svg>
      ),
    },
  ];

  return (
    <div
      className="fixed inset-x-3 bottom-3 z-40 md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="glass-cream rounded-[28px] border border-[#E7DFD4] px-3 pb-2 pt-2.5 shadow-[0_14px_34px_-10px_rgba(44,24,16,0.22)]">
        <form
          onSubmit={handleAskGenie}
          className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-3 shadow-2xs focus-within:border-[#EA580C]"
        >
          <SparkleIcon className="h-4 w-4 shrink-0 text-[#EA580C]" />
          <input
            ref={inputRef}
            type="text"
            value={askInput}
            onChange={(e) => setAskInput(e.target.value)}
            placeholder="Ask Genie anything..."
            aria-label="Ask Genie anything"
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#2C1810] placeholder:text-[#6B5E57] focus:outline-none"
          />
          <Link
            href="/search"
            aria-label="Open search filters"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B5E57] transition-colors hover:bg-[#F4EFE6] hover:text-[#2C1810]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
          </Link>
        </form>

        <nav
          aria-label="Mobile navigation"
          className="mt-2 grid grid-cols-4 items-end gap-1"
        >
          {navItems.map((item) =>
            item.isCenter ? (
              <div key={item.href} className="flex flex-col items-center">
                <motion.div
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                >
                  <Link
                    href={item.href}
                    aria-label="Genie AI"
                    className="-mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#84CC16] shadow-[0_8px_18px_-4px_rgba(101,163,13,0.55)] ring-4 ring-[#FBF8F3]"
                  >
                    {item.icon}
                  </Link>
                </motion.div>
                <span className="mt-0.5 text-[10px] font-bold text-[#3F6212]">
                  {item.label}
                </span>
              </div>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-2xl px-1 text-[10px] font-semibold transition-colors ${
                  item.active
                    ? "bg-[#ECFCCB] text-[#3F6212]"
                    : "text-[#6B5E57] hover:text-[#2C1810]"
                }`}
              >
                {item.icon}
                <span className="mt-0.5">{item.label}</span>
              </Link>
            )
          )}
        </nav>
      </div>
    </div>
  );
}
