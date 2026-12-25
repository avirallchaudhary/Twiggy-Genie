"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ValidationCheckItem } from "@/lib/orders";
import type { Cart, UserProfile } from "@/lib/types";
import { formatDeliveryAddress, isAddressMatchingCity } from "./address";
import { deriveOverBudgetBy } from "./cart-budget";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { FoodImage } from "./ui/FoodImage";
import { ValidationChecklist } from "./ValidationChecklist";

export function CartPageClient() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [validationChecks, setValidationChecks] = useState<ValidationCheckItem[]>([]);
  const [blockedError, setBlockedError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const revalidatingRef = useRef(false);
  const lastRevalidateAtRef = useRef(0);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2800);
  };

  const refreshCart = useCallback(async () => {
    if (revalidatingRef.current) return;
    revalidatingRef.current = true;
    try {
      const cRes = await fetch("/api/cart");
      if (!cRes.ok) return;
      const cJson = (await cRes.json()) as {
        cart?: Cart;
        warning?: string | null;
        validationChecks?: ValidationCheckItem[];
        blockedError?: string | null;
      };
      if (cJson.cart) setCart(cJson.cart);
      setWarning(cJson.warning ?? null);
      setValidationChecks(cJson.validationChecks ?? []);
      setBlockedError(cJson.blockedError ?? null);
      lastRevalidateAtRef.current = Date.now();
    } finally {
      revalidatingRef.current = false;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const sRes = await fetch("/api/session");
        if (sRes.ok) {
          const sJson = (await sRes.json()) as { user?: UserProfile | null };
          if (sJson.user) {
            setUser(sJson.user);
            await refreshCart();
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshCart]);

  // Revalidate cart safety checks when returning from another tab (e.g. after editing profile).
  useEffect(() => {
    if (!user) return;
    const revalidateOnReturn = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRevalidateAtRef.current < 500) return;
      void refreshCart();
    };
    window.addEventListener("focus", revalidateOnReturn);
    document.addEventListener("visibilitychange", revalidateOnReturn);
    return () => {
      window.removeEventListener("focus", revalidateOnReturn);
      document.removeEventListener("visibilitychange", revalidateOnReturn);
    };
  }, [user, refreshCart]);

  const updateQty = async (
    dishId: string,
    quantity: number,
    removedName?: string
  ) => {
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
    if (!res.ok) {
      showToast(json.error ?? "Could not update cart.");
      return;
    }
    if (json.cart) setCart(json.cart);
    setWarning(json.warning ?? null);
    await refreshCart();
    if (quantity <= 0 && removedName) {
      showToast(`Removed ${removedName} from cart.`);
    }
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
    setValidationChecks([]);
    setBlockedError(null);
    showToast("Cart cleared.");
  };

  const cartCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const overBudgetBy = cart
    ? deriveOverBudgetBy(cart.subtotal, validationChecks, user?.budget)
    : 0;
  const hasSafetyViolation =
    Boolean(blockedError) ||
    validationChecks.some(
      (c) => (c.key === "diet" || c.key === "allergy") && c.status !== "pass"
    );

  const cartChecks: ValidationCheckItem[] =
    validationChecks.length > 0
      ? validationChecks
      : user
        ? [
            {
              key: "diet",
              label: `Diet (${user.diet})`,
              status: "pass",
              reason: null,
            },
            {
              key: "allergy",
              label: `Allergens (${user.allergens.length > 0 ? user.allergens.map((a) => a.replace(/_/g, " ")).join(", ") : "None"})`,
              status: "pass",
              reason: null,
            },
            {
              key: "budget",
              label: `Budget (₹${cart?.subtotal ?? 0} / ₹${user.budget})`,
              status: overBudgetBy > 0 ? "fail" : "pass",
              reason:
                overBudgetBy > 0
                  ? `Over budget by ₹${overBudgetBy}.`
                  : null,
            },
          ]
        : [];

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        city={user?.city ?? "Bengaluru"}
        cartCount={cartCount}
        cartTotal={cart?.subtotal ?? 0}
        onCityChange={(_, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
        }}
      />

      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-sm rounded-2xl bg-[#2C1810] px-4 py-2.5 text-xs font-medium text-[#FBF8F3] shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-2 inline-block text-xs font-semibold text-[#6B5E57] hover:text-[#EA580C]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#2C1810]">Your Cart</h1>

        {loading ? (
          <div className="mt-4 h-48 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-center shadow-2xs">
            <p className="text-sm text-[#6B5E57]">
              Sign in to view and manage your cart.
            </p>
            <Link
              href="/account?next=/cart"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white hover:bg-[#c2410c]"
            >
              Sign in
            </Link>
          </div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-8 text-center shadow-2xs">
            <p className="text-sm font-semibold text-[#2C1810]">
              Your cart is empty.
            </p>
            <p className="mt-1 text-xs text-[#6B5E57]">
              Add dishes from Search or ask Genie AI for safe recommendations.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/search"
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white hover:bg-[#c2410c]"
              >
                Browse food
              </Link>
              <Link
                href="/genie"
                className="inline-flex min-h-[44px] items-center rounded-full border border-[#7C3AED] bg-violet-50 px-6 text-sm font-semibold text-[#7C3AED] hover:bg-violet-100"
              >
                Ask Genie AI
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-5 shadow-2xs md:col-span-7">
              <div className="flex items-center justify-between border-b border-[#E7DFD4] pb-3">
                <span className="text-sm font-bold text-[#2C1810]">
                  {cart.restaurantName}
                </span>
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-semibold text-[#6B5E57] hover:text-[#D64545]"
                >
                  Clear cart
                </button>
              </div>

              {cart.items.map((item) => {
                const variantMatch = /\((Regular|Large|Combo|Special)\)\s*$/i.exec(
                  item.dishName
                );
                return (
                  <div
                    key={item.dishId}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DFD4]/60 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E7DFD4] bg-[#F4EFE6]">
                        <FoodImage
                          label={item.dishName}
                          alt={item.dishName}
                          sizes="56px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-[#2C1810]">
                            {item.dishName}
                          </p>
                          {variantMatch && (
                            <span className="rounded-full bg-[#ECFCCB] px-2 py-0.5 text-[10px] font-bold text-[#3F6212]">
                              {variantMatch[1]}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B5E57]">
                          ₹{item.price} each · ₹{item.price * item.quantity}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.dishName}`}
                          onClick={() =>
                            void updateQty(
                              item.dishId,
                              item.quantity - 1,
                              item.dishName
                            )
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7DFD4] bg-[#FBF8F3] font-bold text-[#2C1810] hover:border-[#EA580C]"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.dishName}`}
                          onClick={() =>
                            void updateQty(item.dishId, item.quantity + 1)
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7DFD4] bg-[#FBF8F3] font-bold text-[#2C1810] hover:border-[#EA580C]"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateQty(item.dishId, 0, item.dishName)
                        }
                        aria-label={`Remove ${item.dishName}`}
                        className="min-h-[36px] rounded-xl px-2 text-xs font-semibold text-[#6B5E57] hover:bg-red-50 hover:text-[#D64545]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="h-fit rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-5 shadow-2xs md:col-span-5">
              <h2 className="text-base font-bold text-[#2C1810]">
                Price breakdown
              </h2>
              <div className="mt-3 space-y-2 border-b border-[#E7DFD4] pb-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#6B5E57]">Item subtotal</span>
                  <span className="font-semibold">₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B5E57]">Delivery</span>
                  <span className="font-semibold text-[#65A30D]">Free</span>
                </div>
              </div>
              <div className="mt-3 flex justify-between text-base font-extrabold">
                <span>Total</span>
                <span className="text-[#EA580C]">₹{cart.subtotal}</span>
              </div>

              <ValidationChecklist
                checks={cartChecks}
                addressSummary={formatDeliveryAddress(user.address, user.city)}
              />

              {!isAddressMatchingCity(user.address, user.city) && (
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  Saved address ({user.address}) is in another city.{" "}
                  <Link href="/account" className="font-bold underline">
                    Update address for {user.city}
                  </Link>
                  .
                </p>
              )}

              {hasSafetyViolation && blockedError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#D64545]"
                >
                  {blockedError} Remove the item or update your preferences before checkout.
                </p>
              )}

              {overBudgetBy > 0 && (
                <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#D64545]">
                  Over budget by ₹{overBudgetBy}.
                </p>
              )}

              {warning && overBudgetBy === 0 && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {warning}
                </p>
              )}

              {hasSafetyViolation ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="mt-4 flex min-h-[44px] w-full cursor-not-allowed items-center justify-center rounded-full bg-[#E7DFD4] text-sm font-bold text-[#6B5E57]"
                >
                  Proceed to Checkout
                </button>
              ) : (
                <Link
                  href="/checkout"
                  className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#EA580C] text-sm font-bold text-white transition-colors hover:bg-[#c2410c]"
                >
                  Proceed to Checkout
                </Link>
              )}
            </div>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
