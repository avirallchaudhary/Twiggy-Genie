"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CartItem, Order, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";

interface PreviewState {
  confirmationId: string;
  expiresAt: string;
  restaurantName: string | null;
  items: CartItem[];
  totalAmount: number;
  requiresReconfirm: boolean;
  warning: string | null;
}

export function CheckoutClient() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [reconfirm, setReconfirm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const pRes = await fetch("/api/profile");
        if (!pRes.ok) return;
        const pJson = (await pRes.json()) as { user?: UserProfile };
        if (!pJson.user) return;
        setUser(pJson.user);

        const prevRes = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "preview" }),
        });
        const prevJson = (await prevRes.json()) as PreviewState & {
          error?: string;
        };
        if (!prevRes.ok) {
          setError(prevJson.error ?? "Your cart is empty.");
          return;
        }
        setPreview(prevJson);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setError(null);
    setPlacing(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "place",
          confirmationId: preview.confirmationId,
          reconfirmOverLimit: reconfirm,
        }),
      });
      const json = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !json.order) {
        setError(json.error ?? "Could not place order.");
        return;
      }
      router.push(`/orders/${json.order.id}`);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={user?.city ?? "Bengaluru"}
        cartCount={preview?.items.reduce((s, i) => s + i.quantity, 0) ?? 0}
        cartTotal={preview?.totalAmount ?? 0}
        onCityChange={(_, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-2 inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#202020]">Checkout</h1>

        {loading ? (
          <div className="mt-4 h-52 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#747474]">
              Sign in to preview and place your order.
            </p>
            <Link
              href="/account?next=/checkout"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : !preview ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#D64545]">
              {error ?? "No items ready for checkout."}
            </p>
            <Link
              href="/cart"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#202020] px-5 text-sm font-bold text-white"
            >
              Back to Cart
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs">
            <div className="border-b border-stone-200 pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#747474]">
                Delivering to
              </p>
              <p className="mt-1 text-sm font-bold text-[#202020]">
                {user.name || user.email} · {user.address || "City centre"},{" "}
                {user.city}
              </p>
            </div>

            <div>
              <p className="text-sm font-bold text-[#202020]">
                {preview.restaurantName}
              </p>
              <div className="mt-2 space-y-2 border-y border-stone-200 py-3 text-sm">
                {preview.items.map((item) => (
                  <div key={item.dishId} className="flex justify-between">
                    <span>
                      {item.dishName} × {item.quantity}
                    </span>
                    <span className="font-semibold">
                      ₹{item.price * item.quantity}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between text-base font-extrabold">
                <span>Order Total</span>
                <span className="text-[#F26B21]">₹{preview.totalAmount}</span>
              </div>
            </div>

            {preview.warning && (
              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {preview.warning}
              </p>
            )}

            {preview.requiresReconfirm && (
              <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-stone-200 bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#202020]">
                <input
                  type="checkbox"
                  checked={reconfirm}
                  onChange={(e) => setReconfirm(e.target.checked)}
                  className="h-4 w-4 accent-[#F26B21]"
                />
                <span>
                  I explicitly confirm placing this order above ₹2,000.
                </span>
              </label>
            )}

            {error && (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#D64545]">
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <Link
                href="/cart"
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-stone-300 text-sm font-semibold text-[#202020]"
              >
                Back to Cart
              </Link>
              <button
                type="button"
                disabled={
                  placing || (preview.requiresReconfirm && !reconfirm)
                }
                onClick={() => void handlePlaceOrder()}
                className="min-h-[44px] flex-1 rounded-xl bg-[#F26B21] text-sm font-bold text-white hover:bg-[#dc5b16] disabled:opacity-50"
              >
                {placing ? "Placing order..." : "Confirm & Place Order"}
              </button>
            </div>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
