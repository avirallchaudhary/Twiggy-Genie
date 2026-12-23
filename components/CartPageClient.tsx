"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { FoodImage } from "./ui/FoodImage";

export function CartPageClient() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const pRes = await fetch("/api/profile");
        if (pRes.ok) {
          const pJson = (await pRes.json()) as { user?: UserProfile };
          if (pJson.user) {
            setUser(pJson.user);
            const cRes = await fetch("/api/cart");
            if (cRes.ok) {
              const cJson = (await cRes.json()) as {
                cart?: Cart;
                warning?: string | null;
              };
              if (cJson.cart) setCart(cJson.cart);
              setWarning(cJson.warning ?? null);
            }
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const updateQty = async (dishId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", dishId, quantity }),
    });
    const json = (await res.json()) as {
      cart?: Cart;
      warning?: string | null;
    };
    if (json.cart) setCart(json.cart);
    setWarning(json.warning ?? null);
  };

  const clearAll = async () => {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear" }),
    });
    const json = (await res.json()) as { cart?: Cart };
    if (json.cart) setCart(json.cart);
    setWarning(null);
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={user?.city ?? "Bengaluru"}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        onCityChange={(_, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-2 inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#202020]">Your Cart</h1>

        {loading ? (
          <div className="mt-4 h-48 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#747474]">
              Sign in to view and manage your cart.
            </p>
            <Link
              href="/account?next=/cart"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-8 text-center">
            <p className="text-sm text-[#747474]">Your cart is empty.</p>
            <div className="mt-4 flex justify-center gap-3">
              <Link
                href="/search"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
              >
                Browse food
              </Link>
              <Link
                href="/genie"
                className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-300 px-5 text-sm font-semibold text-[#202020]"
              >
                Ask Genie AI
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 md:col-span-7">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <span className="text-sm font-bold">{cart.restaurantName}</span>
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-semibold text-[#747474] hover:text-[#D64545]"
                >
                  Clear cart
                </button>
              </div>

              {cart.items.map((item) => (
                <div
                  key={item.dishId}
                  className="flex items-center justify-between gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                    <FoodImage
                      label={item.dishName}
                      alt={item.dishName}
                      sizes="56px"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#202020]">
                      {item.dishName}
                    </p>
                    <p className="text-xs text-[#747474]">
                      ₹{item.price} each
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void updateQty(item.dishId, item.quantity - 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 font-bold"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-sm font-bold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => void updateQty(item.dishId, item.quantity + 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="h-fit rounded-2xl border border-stone-200 bg-white p-5 md:col-span-5">
              <h2 className="text-base font-bold text-[#202020]">
                Price breakdown
              </h2>
              <div className="mt-3 space-y-2 border-b border-stone-200 pb-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#747474]">Item subtotal</span>
                  <span className="font-semibold">₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#747474]">Delivery</span>
                  <span className="font-semibold text-[#13845B]">Free</span>
                </div>
              </div>
              <div className="mt-3 flex justify-between text-base font-extrabold">
                <span>Total</span>
                <span>₹{cart.subtotal}</span>
              </div>

              {warning && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {warning}
                </p>
              )}

              <Link
                href="/checkout"
                className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#F26B21] text-sm font-bold text-white hover:bg-[#dc5b16]"
              >
                Proceed to Checkout
              </Link>
            </div>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
