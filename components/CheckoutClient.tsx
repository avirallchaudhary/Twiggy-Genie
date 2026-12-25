"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ValidationCheckItem } from "@/lib/orders";
import type { CartItem, Order, UserProfile } from "@/lib/types";
import { formatDeliveryAddress, isAddressMatchingCity } from "./address";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { ValidationChecklist } from "./ValidationChecklist";

interface PreviewState {
  confirmationId?: string;
  expiresAt?: string;
  restaurantName: string | null;
  items: CartItem[];
  totalAmount: number;
  requiresReconfirm: boolean;
  warning: string | null;
  validationChecks?: ValidationCheckItem[];
  blockedError?: string | null;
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
        const sRes = await fetch("/api/session");
        if (!sRes.ok) return;
        const sJson = (await sRes.json()) as { user?: UserProfile | null };
        if (!sJson.user) return;
        setUser(sJson.user);

        const prevRes = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "preview" }),
        });
        const prevJson = (await prevRes.json()) as PreviewState & {
          error?: string;
        };
        if (!prevRes.ok) {
          if (prevJson.validationChecks && prevJson.items) {
            setPreview({
              ...prevJson,
              requiresReconfirm: Boolean(prevJson.requiresReconfirm),
              warning: prevJson.warning ?? null,
              blockedError: prevJson.error ?? "Order failed safety validation.",
            });
          }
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
    if (!preview || !preview.confirmationId) return;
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

  const overBudgetBy =
    user && preview ? Math.max(0, preview.totalAmount - user.budget) : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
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
          className="mb-2 inline-block text-xs font-semibold text-[#6B5E57] hover:text-[#EA580C]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#2C1810]">Checkout</h1>

        {loading ? (
          <div className="mt-4 h-52 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-center shadow-2xs">
            <p className="text-sm text-[#6B5E57]">
              Sign in to preview and place your order.
            </p>
            <Link
              href="/account?next=/checkout"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : !preview ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-center shadow-2xs">
            <p className="text-sm text-[#D64545]">
              {error ?? "No items ready for checkout."}
            </p>
            <Link
              href="/cart"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#2C1810] px-6 text-sm font-bold text-white"
            >
              Back to Cart
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
            <div className="border-b border-[#E7DFD4] pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6B5E57]">
                Delivering to
              </p>
              <p className="mt-1 text-sm font-bold text-[#2C1810]">
                {user.name || user.email} ·{" "}
                {formatDeliveryAddress(user.address, user.city)}
              </p>
              {!isAddressMatchingCity(user.address, user.city) && (
                <p className="mt-1.5 text-xs font-medium text-amber-800">
                  Saved address belongs to another city.{" "}
                  <Link href="/account" className="font-bold underline">
                    Update address for {user.city}
                  </Link>
                  .
                </p>
              )}
            </div>

            <div>
              <p className="text-sm font-bold text-[#2C1810]">
                {preview.restaurantName}
              </p>
              <div className="mt-2 space-y-2 border-y border-[#E7DFD4] py-3 text-sm">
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
                <span className="text-[#EA580C]">₹{preview.totalAmount}</span>
              </div>
            </div>

            <ValidationChecklist
              checks={preview.validationChecks}
              addressSummary={formatDeliveryAddress(user.address, user.city)}
            />

            {overBudgetBy > 0 && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#D64545]">
                Over budget by ₹{overBudgetBy}. Reduce items or adjust your
                budget before placing this order.
              </p>
            )}

            {preview.warning && overBudgetBy === 0 && (
              <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {preview.warning}
              </p>
            )}

            {preview.requiresReconfirm && !preview.blockedError && overBudgetBy === 0 && (
              <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#E7DFD4] bg-[#FBF8F3] px-3.5 text-xs font-semibold text-[#2C1810]">
                <input
                  type="checkbox"
                  checked={reconfirm}
                  onChange={(e) => setReconfirm(e.target.checked)}
                  className="h-4 w-4 accent-[#EA580C]"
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

            <p className="rounded-xl border border-[#E7DFD4] bg-[#FBF8F3] px-3.5 py-2 text-center text-xs font-medium text-[#6B5E57]">
              Demo order · No real payment required.
            </p>

            <div className="flex gap-3 pt-1">
              <Link
                href="/cart"
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-[#E7DFD4] text-sm font-semibold text-[#2C1810] hover:bg-[#F4EFE6]"
              >
                Back to Cart
              </Link>
              <button
                type="button"
                disabled={
                  placing ||
                  Boolean(preview.blockedError) ||
                  overBudgetBy > 0 ||
                  !preview.confirmationId ||
                  (preview.requiresReconfirm && !reconfirm)
                }
                onClick={() => void handlePlaceOrder()}
                className="min-h-[44px] flex-1 rounded-full bg-[#EA580C] text-sm font-bold text-white transition-colors hover:bg-[#c2410c] disabled:opacity-50"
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
