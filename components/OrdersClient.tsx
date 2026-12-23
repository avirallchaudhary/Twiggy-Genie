"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Cart, Order, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { Badge } from "./ui/Badge";

export function OrdersClient() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const pRes = await fetch("/api/profile");
        if (!pRes.ok) return;
        const pJson = (await pRes.json()) as { user?: UserProfile };
        if (!pJson.user) return;
        setUser(pJson.user);

        const [oRes, cRes] = await Promise.all([
          fetch("/api/orders"),
          fetch("/api/cart"),
        ]);
        if (oRes.ok) {
          const oJson = (await oRes.json()) as { orders?: Order[] };
          setOrders(oJson.orders ?? []);
        }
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
  }, []);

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

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-2 inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#202020]">My Orders</h1>

        {loading ? (
          <div className="mt-4 h-48 animate-pulse rounded-2xl border border-stone-200 bg-white" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-6 text-center">
            <p className="text-sm text-[#747474]">
              Sign in to view your order history and live tracking.
            </p>
            <Link
              href="/account?next=/orders"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-8 text-center">
            <p className="text-sm text-[#747474]">
              You have not placed any orders yet.
            </p>
            <Link
              href="/search"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
            >
              Explore restaurants
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs transition-colors hover:border-[#F26B21]"
              >
                <div>
                  <h2 className="text-sm font-bold text-[#202020]">
                    {order.restaurantName}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#747474]">
                    {order.items
                      .map((i) => `${i.dishName} × ${i.quantity}`)
                      .join(", ")}
                  </p>
                  <p className="mt-1 text-[11px] text-[#747474]">
                    Placed {new Date(order.placedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-[#202020]">
                    ₹{order.totalAmount}
                  </span>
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
              </Link>
            ))}
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
