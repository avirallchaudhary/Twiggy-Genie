"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import type { Cart, Order, OrderStatus, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { Badge } from "./ui/Badge";

const TIMELINE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: "PLACED", label: "Order placed" },
  { status: "ACCEPTED", label: "Restaurant accepted" },
  { status: "PREPARING", label: "Preparing food" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { status: "DELIVERED", label: "Delivered" },
];

export function OrderDetailClient({ orderId }: { orderId: string }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = useCallback(async () => {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "track", orderId }),
    });
    const json = (await res.json()) as { order?: Order; error?: string };
    if (!res.ok || !json.order) {
      setError(json.error ?? "Order not found.");
      return;
    }
    setOrder(json.order);
  }, [orderId]);

  useEffect(() => {
    (async () => {
      try {
        const pRes = await fetch("/api/profile");
        if (!pRes.ok) return;
        const pJson = (await pRes.json()) as { user?: UserProfile };
        if (!pJson.user) return;
        setUser(pJson.user);
        const [, cRes] = await Promise.all([
          fetchOrder(),
          fetch("/api/cart"),
        ]);
        if (cRes.ok) {
          const cJson = (await cRes.json()) as { cart?: Cart };
          if (cJson.cart) {
            setCartCount(
              cJson.cart.items.reduce((sum, item) => sum + item.quantity, 0)
            );
            setCartTotal(cJson.cart.subtotal);
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [fetchOrder]);

  useEffect(() => {
    if (
      !order ||
      order.status === "DELIVERED" ||
      order.status === "CANCELLED"
    ) {
      return;
    }
    const timer = setInterval(() => {
      void fetchOrder();
    }, 5000);
    return () => clearInterval(timer);
  }, [order, fetchOrder]);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", orderId: order.id }),
      });
      const json = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !json.order) {
        setError(json.error ?? "Could not cancel order.");
        return;
      }
      setOrder(json.order);
    } finally {
      setCancelling(false);
    }
  };

  const activeIdx = order
    ? TIMELINE_STEPS.findIndex((s) => s.status === order.status)
    : -1;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={user?.city ?? "Bengaluru"}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onCityChange={(_, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <Link
          href="/orders"
          className="text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to My Orders
        </Link>

        {loading ? (
          <div className="mt-4 h-56 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#747474]">
              Sign in to track this order.
            </p>
            <Link
              href={`/account?next=/orders/${orderId}`}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : !order ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#D64545]">
              {error ?? "Order not found."}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
              <div>
                <h1 className="text-xl font-extrabold text-[#202020]">
                  {order.restaurantName}
                </h1>
                <p className="mt-0.5 text-xs text-[#747474]">
                  Order ID: {order.id}
                </p>
              </div>
              <Badge
                tone={
                  order.status === "DELIVERED"
                    ? "green"
                    : order.status === "CANCELLED"
                      ? "red"
                      : "orange"
                }
              >
                {order.status}
              </Badge>
            </div>

            {order.status !== "CANCELLED" ? (
              <div className="space-y-3 py-2">
                <div className="relative h-2 w-full rounded-full bg-stone-200">
                  <motion.div
                    className="h-2 rounded-full bg-[#F26B21]"
                    animate={{
                      width: `${Math.max(0, activeIdx) * 25}%`,
                    }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  />
                </div>
                <div className="grid grid-cols-5 gap-1 text-[11px]">
                  {TIMELINE_STEPS.map((step, idx) => (
                    <div
                      key={step.status}
                      className={`text-center font-semibold ${
                        idx <= activeIdx ? "text-[#202020]" : "text-[#747474]"
                      }`}
                    >
                      {step.label}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#D64545]">
                This order was cancelled
                {order.cancelledAt
                  ? ` on ${new Date(order.cancelledAt).toLocaleString()}`
                  : ""}
                .
              </p>
            )}

            <div className="space-y-2 border-y border-stone-200 py-4 text-sm">
              {order.items.map((item) => (
                <div key={item.dishId} className="flex justify-between">
                  <span>
                    {item.dishName} × {item.quantity}
                  </span>
                  <span className="font-semibold">
                    ₹{item.price * item.quantity}
                  </span>
                </div>
              ))}
              <div className="flex justify-between pt-2 text-base font-extrabold">
                <span>Total</span>
                <span>₹{order.totalAmount}</span>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-[#D64545]">
                {error}
              </p>
            )}

            {(order.status === "PLACED" || order.status === "ACCEPTED") && (
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleCancel()}
                className="min-h-[44px] w-full rounded-xl border border-[#D64545] bg-white text-sm font-bold text-[#D64545] hover:bg-red-50 disabled:opacity-50"
              >
                {cancelling ? "Cancelling..." : "Cancel order"}
              </button>
            )}
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
