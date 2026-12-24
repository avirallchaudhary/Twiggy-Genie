"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { ValidationCheckItem } from "@/lib/orders";
import type { Cart, Order, OrderStatus } from "@/lib/types";
import { FoodImage } from "./ui/FoodImage";
import { ValidationChecklist } from "./ValidationChecklist";

interface PreviewData {
  confirmationId?: string;
  expiresAt?: string;
  restaurantName: string | null;
  items: Cart["items"];
  totalAmount: number;
  requiresReconfirm: boolean;
  warning: string | null;
  validationChecks?: ValidationCheckItem[];
  blockedError?: string | null;
}

const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function OrderProgressTrack({ status }: { status: OrderStatus }) {
  if (status === "CANCELLED") {
    return (
      <p className="mt-2 rounded bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700">
        Order cancelled
      </p>
    );
  }

  const activeIdx = Math.max(0, ORDER_STEPS.indexOf(status));
  const percent = (activeIdx / (ORDER_STEPS.length - 1)) * 100;

  return (
    <div className="mt-3">
      <div className="relative h-2 w-full rounded-full bg-zinc-200">
        <motion.div
          className="h-2 rounded-full bg-orange-500"
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
        <motion.div
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-600 shadow-xs"
          initial={{ left: "0%" }}
          animate={{ left: `${percent}%` }}
          transition={{ type: "spring", stiffness: 320, damping: 26 }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-medium text-zinc-500">
        <span>Placed</span>
        <span>Prep</span>
        <span>On way</span>
        <span>Done</span>
      </div>
    </div>
  );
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
  onToast: (message: string, isError?: boolean) => void;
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
        if (json.validationChecks && json.items) {
          setReconfirmChecked(false);
          setPreview({
            ...json,
            requiresReconfirm: Boolean(json.requiresReconfirm),
            warning: json.warning ?? null,
            blockedError: json.error ?? "Order failed safety validation.",
          });
          return;
        }
        onToast(json.error ?? "Could not preview order.", true);
        return;
      }
      setReconfirmChecked(false);
      setPreview(json);
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview || !preview.confirmationId) return;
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
        onToast(json.error ?? "Could not place order.", true);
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
        onToast(json.error ?? "Could not cancel order.", true);
        return;
      }
      onOrderUpdated(json.order);
      onToast("Order cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const itemCount =
    cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

  const panelBody = (
    <div className="flex max-h-full flex-col gap-3">
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 pb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-zinc-900">Your Cart</h2>
          <motion.span
            id="desktop-cart-target"
            key={itemCount}
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 520, damping: 20 }}
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-xs font-bold text-white"
          >
            {itemCount}
          </motion.span>
        </div>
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

      <div className="max-h-[38vh] space-y-2.5 overflow-y-auto pr-1">

        {!cart || cart.items.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Your cart is empty. Tap a category or add a dish from chat.
          </p>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-zinc-700">
              {cart.restaurantName}
            </p>
            {cart.items.map((item) => (
              <div
                key={item.dishId}
                className="flex items-center justify-between gap-2.5 rounded-lg border border-stone-200 bg-[#fcfaf7] p-2.5"
              >
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                  <FoodImage
                    label={item.dishName}
                    alt={item.dishName}
                    sizes="44px"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-900">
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
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm font-bold text-zinc-800 hover:bg-zinc-100"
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
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm font-bold text-zinc-800 hover:bg-zinc-100"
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
            <OrderProgressTrack status={activeOrder.status} />
            {(activeOrder.status === "PLACED" ||
              activeOrder.status === "ACCEPTED") && (
              <motion.button
                type="button"
                disabled={busy}
                whileTap={{ scale: 0.97 }}
                onClick={handleCancelOrder}
                className="mt-3 min-h-[44px] w-full rounded-md border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                Cancel order
              </motion.button>
            )}
          </div>
        )}
      </div>

      {cart && cart.items.length > 0 && (
        <div className="shrink-0 border-t border-zinc-200 pt-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium text-zinc-700">Total</span>
            <motion.span
              key={cart.subtotal}
              initial={{ scale: 1.12 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 450, damping: 22 }}
              className="text-lg font-bold text-orange-600"
            >
              Rs {cart.subtotal}
            </motion.span>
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
      <aside className="hidden h-fit max-h-full w-80 shrink-0 flex-col rounded-lg border border-zinc-200 bg-white p-4 shadow-xs lg:flex xl:w-96">
        {panelBody}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 flex items-end bg-black/45 lg:hidden"
          >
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
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {preview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 6 }}
              transition={{ type: "spring", stiffness: 360, damping: 26 }}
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
                    <span className="font-medium">
                      Rs {i.price * i.quantity}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-900">
                  Total
                </span>
                <span className="text-lg font-bold text-orange-600">
                  Rs {preview.totalAmount}
                </span>
              </div>

              <ValidationChecklist checks={preview.validationChecks} />

              {preview.blockedError && (
                <p className="mt-2 rounded bg-red-50 px-2.5 py-1.5 text-xs font-medium text-[#D64545]">
                  {preview.blockedError}
                </p>
              )}

              {preview.warning && (
                <p className="mt-2 rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                  {preview.warning}
                </p>
              )}

              {preview.requiresReconfirm && !preview.blockedError && (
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
                    busy ||
                    Boolean(preview.blockedError) ||
                    !preview.confirmationId ||
                    (preview.requiresReconfirm && !reconfirmChecked)
                  }
                  whileTap={{ scale: 0.97 }}
                  onClick={handlePlaceOrder}
                  className="min-h-[44px] flex-1 rounded-md bg-orange-500 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                >
                  {busy ? "Placing..." : "Place order"}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
