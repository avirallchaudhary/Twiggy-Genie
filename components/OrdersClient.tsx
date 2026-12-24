"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Cart, Order, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import { Badge } from "./ui/Badge";

export function OrdersClient() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const sRes = await fetch("/api/session");
        if (!sRes.ok) return;
        const sJson = (await sRes.json()) as { user?: UserProfile | null };
        if (!sJson.user) return;
        setUser(sJson.user);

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

  const handleReorder = async (order: Order) => {
    setReorderingId(order.id);
    setError(null);
    try {
      await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear" }),
      });
      for (const item of order.items) {
        const res = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add",
            dishId: item.dishId,
            quantity: item.quantity,
          }),
        });
        if (!res.ok) {
          const json = (await res.json()) as { error?: string };
          setError(json.error ?? `Could not reorder ${item.dishName}.`);
          return;
        }
      }
      router.push("/cart");
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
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
          className="mb-2 inline-block text-xs font-semibold text-[#6B5E57] hover:text-[#EA580C]"
        >
          ‹ Back to Home
        </Link>
        <h1 className="text-2xl font-extrabold text-[#2C1810]">My Orders</h1>

        {error && (
          <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-[#D64545]">
            {error}
          </p>
        )}

        {loading ? (
          <div className="mt-4 h-48 animate-pulse rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9]" />
        ) : !user ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 text-center shadow-2xs">
            <p className="text-sm text-[#6B5E57]">
              Sign in to view your order history and live tracking.
            </p>
            <Link
              href="/account?next=/orders"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white"
            >
              Sign in
            </Link>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-8 text-center shadow-2xs">
            <p className="text-sm font-semibold text-[#2C1810]">
              You have not placed any orders yet.
            </p>
            <Link
              href="/search"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#EA580C] px-6 text-sm font-bold text-white"
            >
              Explore restaurants
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-4 shadow-2xs transition-colors hover:border-[#EA580C]"
              >
                <Link href={`/orders/${order.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#2C1810]">
                      {order.restaurantName}
                    </h2>
                    <span className="text-[11px] font-mono text-[#6B5E57]">
                      {order.id}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B5E57]">
                    {order.items
                      .map((i) => `${i.dishName} × ${i.quantity}`)
                      .join(", ")}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6B5E57]">
                    Placed {new Date(order.placedAt).toLocaleString()}
                  </p>
                </Link>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-bold text-[#2C1810]">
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
                  <button
                    type="button"
                    disabled={reorderingId === order.id}
                    onClick={() => void handleReorder(order)}
                    className="min-h-[38px] rounded-full border border-[#E7DFD4] bg-[#FBF8F3] px-3.5 text-xs font-bold text-[#2C1810] transition-colors hover:border-[#EA580C] hover:text-[#EA580C] disabled:opacity-50"
                  >
                    {reorderingId === order.id ? "Adding..." : "Reorder"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
