"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import type { Cart, Order } from "@/lib/types";

interface PreviewData {
  confirmationId: string;
  expiresAt: string;
  restaurantName: string | null;
  items: Cart["items"];
  totalAmount: number;
  requiresReconfirm: boolean;
  warning: string | null;
}

interface CartPanelProps {
  cart: Cart | null;
  warning: string | null;
  activeOrder: Order | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onOrderPlaced: (order: Order) => void;
  onOrderUpdated: (order: Order) => void;
  onToast: (message: string) => void;
}

export function CartPanel({
  cart,
  warning,
  activeOrder,
  mobileOpen,
  onCloseMobile,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  onOrderUpdated,
  onToast,
}: CartPanelProps) {
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [reconfirmChecked, setReconfirmChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  // Poll track_order every 5 seconds while an order is active.
  useEffect(() => {
    if (
      !activeOrder ||
      activeOrder.status === "DELIVERED" ||
      activeOrder.status === "CANCELLED"
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "track", orderId: activeOrder.id }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as { order?: Order };
        if (json.order) onOrderUpdated(json.order);
      } catch {
        // Ignore transient polling errors.
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [activeOrder, onOrderUpdated]);

  const handlePreview = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview" }),
      });
      const json = (await res.json()) as PreviewData & { error?: string };
      if (!res.ok) {
        onToast(json.error ?? "Could not preview order.");
        return;
      }
      setReconfirmChecked(false);
      setPreview(json);
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "place",
          confirmationId: preview.confirmationId,
          reconfirmOverLimit: reconfirmChecked,
        }),
      });
      const json = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !json.order) {
        onToast(json.error ?? "Could not place order.");
        return;
      }
      setPreview(null);
      onOrderPlaced(json.order);
      onToast(`Order ${json.order.id} placed.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) return;
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", orderId: activeOrder.id }),
      });
      const json = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !json.order) {
        onToast(json.error ?? "Could not cancel order.");
        return;
      }
      onOrderUpdated(json.order);
      onToast("Order cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const panelBody = (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
          <h2 className="text-base font-bold text-zinc-900">Your Cart</h2>
          {cart && cart.items.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="min-h-[36px] text-xs font-medium text-zinc-500 hover:text-zinc-900"
            >
              Clear
            </button>
          )}
        </div>

        {!cart || cart.items.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Your cart is empty. Ask Genie for food or tap Add on any dish.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-zinc-700">
              {cart.restaurantName}
            </p>
            {cart.items.map((item) => (
              <div
                key={item.dishId}
                className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900">
                    {item.dishName}
                  </p>
                  <p className="text-xs font-semibold text-orange-600">
                    Rs {item.price * item.quantity}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onUpdateQty(item.dishId, item.quantity - 1)}
                    aria-label={`Decrease ${item.dishName}`}
                    className="flex h-11 w-11 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm font-bold text-zinc-800 hover:bg-zinc-100"
                  >
                    -
                  </motion.button>
                  <span className="w-6 text-center text-sm font-semibold">
                    {item.quantity}
                  </span>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
                    aria-label={`Increase ${item.dishName}`}
                    className="flex h-11 w-11 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm font-bold text-zinc-800 hover:bg-zinc-100"
                  >
                    +
                  </motion.button>
                </div>
              </div>
            ))}
          </div>
        )}

        {warning && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {warning}
          </p>
        )}

        {activeOrder && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">
                Latest order
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  activeOrder.status === "DELIVERED"
                    ? "bg-green-100 text-green-700"
                    : activeOrder.status === "CANCELLED"
                      ? "bg-zinc-200 text-zinc-700"
                      : "bg-orange-100 text-orange-700"
                }`}
              >
                {activeOrder.status}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-600">
              {activeOrder.restaurantName} · Rs {activeOrder.totalAmount}
            </p>
            {(activeOrder.status === "PLACED" ||
              activeOrder.status === "ACCEPTED") && (
              <motion.button
                type="button"
                disabled={busy}
                whileTap={{ scale: 0.97 }}
                onClick={handleCancelOrder}
                className="mt-2 min-h-[44px] w-full rounded-md border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                Cancel order
              </motion.button>
            )}
          </div>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="border-t border-zinc-200 pt-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-700">Total</span>
            <span className="text-lg font-bold text-orange-600">
              Rs {cart.subtotal}
            </span>
          </div>
          <motion.button
            type="button"
            disabled={busy}
            whileTap={{ scale: 0.97 }}
            onClick={handlePreview}
            className="min-h-[44px] w-full rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
          >
            {busy ? "Loading..." : "Preview order"}
          </motion.button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden h-full w-80 shrink-0 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-4 shadow-xs lg:block xl:w-96">
        {panelBody}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex items-end bg-black/45 lg:hidden">
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="max-h-[82vh] w-full rounded-t-2xl bg-white p-4 shadow-xl"
            >
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="min-h-[44px] px-3 text-xs font-semibold text-zinc-500"
                >
                  Close
                </button>
              </div>
              {panelBody}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-lg"
          >
            <h3 className="text-base font-bold text-zinc-900">
              Confirm your order
            </h3>
            <p className="mt-1 text-xs text-zinc-600">
              {preview.restaurantName}
            </p>

            <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto border-y border-zinc-200 py-2.5 text-sm">
              {preview.items.map((i) => (
                <div key={i.dishId} className="flex justify-between">
                  <span>
                    {i.dishName} x{i.quantity}
                  </span>
                  <span className="font-medium">Rs {i.price * i.quantity}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900">Total</span>
              <span className="text-lg font-bold text-orange-600">
                Rs {preview.totalAmount}
              </span>
            </div>

            {preview.warning && (
              <p className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                {preview.warning}
              </p>
            )}

            {preview.requiresReconfirm && (
              <label className="mt-3 flex min-h-[44px] items-center gap-2 text-xs text-zinc-800">
                <input
                  type="checkbox"
                  checked={reconfirmChecked}
                  onChange={(e) => setReconfirmChecked(e.target.checked)}
                  className="h-4 w-4 accent-orange-500"
                />
                <span>I confirm placing this order above Rs 2,000.</span>
              </label>
            )}

            <div className="mt-4 flex gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setPreview(null)}
                className="min-h-[44px] flex-1 rounded-md border border-zinc-300 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </motion.button>
              <motion.button
                type="button"
                disabled={
                  busy || (preview.requiresReconfirm && !reconfirmChecked)
                }
                whileTap={{ scale: 0.97 }}
                onClick={handlePlaceOrder}
                className="min-h-[44px] flex-1 rounded-md bg-orange-500 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
              >
                {busy ? "Placing..." : "Place order"}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </>
  );
}
