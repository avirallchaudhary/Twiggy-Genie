"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DietType, UserProfile } from "@/lib/types";
import { AppHeader } from "./AppHeader";

interface GroupParticipantView {
  id: string;
  name: string;
  diet: DietType;
  allergens: string[];
}

interface GroupItemView {
  id: string;
  participantId: string;
  participantName: string;
  dishId: string;
  dishName: string;
  price: number;
  quantity: number;
}

interface GroupData {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: "OPEN" | "PLACED" | "REVOKED";
  placedOrderId?: string | null;
  expiresAt: string;
  participants: GroupParticipantView[];
  items: GroupItemView[];
}

interface MenuDishSimple {
  id: string;
  name: string;
  price: number;
  veg_type: string;
  allergens: string[];
}

const DIETS: DietType[] = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGEN_OPTIONS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

export function GroupOrderClient({
  shareToken,
  menuDishes,
}: {
  shareToken: string;
  menuDishes: MenuDishSimple[];
}) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [group, setGroup] = useState<GroupData | null>(null);
  const [subtotal, setSubtotal] = useState(0);
  const [isHost, setIsHost] = useState(false);
  const [activeParticipantId, setActiveParticipantId] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [joinName, setJoinName] = useState("");
  const [joinDiet, setJoinDiet] = useState<DietType>("veg");
  const [joinAllergens, setJoinAllergens] = useState<string[]>([]);

  const [previewData, setPreviewData] = useState<{
    confirmationId: string;
    totalAmount: number;
    requiresReconfirm: boolean;
    warning: string | null;
  } | null>(null);
  const [reconfirm, setReconfirm] = useState(false);

  const loadGroup = useCallback(async () => {
    const res = await fetch(
      `/api/group-orders?token=${encodeURIComponent(shareToken)}`
    );
    const json = (await res.json()) as {
      group?: GroupData;
      subtotal?: number;
      isHost?: boolean;
      activeParticipantId?: string | null;
      error?: string;
    };
    if (!res.ok || !json.group) {
      setError(json.error ?? "Group order not found.");
      setLoading(false);
      return;
    }
    setGroup(json.group);
    setSubtotal(json.subtotal ?? 0);
    setIsHost(Boolean(json.isHost));
    setActiveParticipantId(json.activeParticipantId ?? null);
    setLoading(false);
  }, [shareToken]);

  useEffect(() => {
    (async () => {
      const sRes = await fetch("/api/session");
      if (sRes.ok) {
        const sJson = (await sRes.json()) as { user?: UserProfile | null };
        if (sJson.user) setUser(sJson.user);
      }
      await loadGroup();
    })();
  }, [loadGroup]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "join",
        shareToken,
        name: joinName,
        diet: joinDiet,
        allergens: joinAllergens,
      }),
    });
    const json = (await res.json()) as { participantId?: string; error?: string };
    if (!res.ok || !json.participantId) {
      setError(json.error ?? "Could not join group order.");
      return;
    }
    setNotice("Joined group order with your dietary preferences.");
    await loadGroup();
  };

  const handleAddDish = async (dishId: string) => {
    setError(null);
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_item",
        shareToken,
        dishId,
        quantity: 1,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error ?? "Could not add dish.");
      return;
    }
    setPreviewData(null);
    await loadGroup();
  };

  const handleUpdateQty = async (itemId: string, quantity: number) => {
    setError(null);
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_item",
        shareToken,
        itemId,
        quantity,
      }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setError(json.error ?? "Could not update item.");
      return;
    }
    setPreviewData(null);
    await loadGroup();
  };

  const handlePreview = async () => {
    setError(null);
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview", shareToken }),
    });
    const json = (await res.json()) as {
      confirmationId?: string;
      totalAmount?: number;
      requiresReconfirm?: boolean;
      warning?: string | null;
      error?: string;
    };
    if (!res.ok || !json.confirmationId) {
      setError(json.error ?? "Preview failed.");
      return;
    }
    setPreviewData({
      confirmationId: json.confirmationId,
      totalAmount: json.totalAmount ?? subtotal,
      requiresReconfirm: Boolean(json.requiresReconfirm),
      warning: json.warning ?? null,
    });
  };

  const handlePlace = async () => {
    if (!previewData) return;
    setError(null);
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "place",
        shareToken,
        confirmationId: previewData.confirmationId,
        reconfirmOverLimit: reconfirm,
      }),
    });
    const json = (await res.json()) as { order?: { id: string }; error?: string };
    if (!res.ok || !json.order) {
      setError(json.error ?? "Could not place group order.");
      return;
    }
    router.push(`/orders/${json.order.id}`);
  };

  const handleRevoke = async () => {
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke", shareToken }),
    });
    if (res.ok) await loadGroup();
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={user?.city ?? "Bengaluru"}
        cartCount={0}
        onCityChange={(newCity, updatedUser) => {
          if (updatedUser) setUser(updatedUser);
          router.push(`/search?city=${encodeURIComponent(newCity)}`);
        }}
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <Link
          href="/"
          className="inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>

        {loading ? (
          <div className="space-y-3">
            <h1 className="sr-only">Loading group order</h1>
            <div className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white" />
          </div>
        ) : !group ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <h1 className="text-lg font-extrabold text-[#D64545]">
              Group order unavailable
            </h1>
            <p className="mt-1 text-sm text-[#D64545]">
              {error ?? "Group order not found."}
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-extrabold text-[#202020]">
                    Group Order · {group.restaurantName}
                  </h1>
                  <p className="mt-1 text-xs text-[#747474]">
                    Status: <strong>{group.status}</strong> ·{" "}
                    {group.participants.length} participant(s) · Total: ₹
                    {subtotal}
                  </p>
                </div>
                {isHost && group.status === "OPEN" && (
                  <button
                    type="button"
                    onClick={() => void handleRevoke()}
                    className="min-h-[38px] rounded-xl border border-red-200 px-3 text-xs font-semibold text-[#D64545] hover:bg-red-50"
                  >
                    Revoke Share Link
                  </button>
                )}
              </div>
              {error && (
                <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-[#D64545]">
                  {error}
                </p>
              )}
              {notice && (
                <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-[#13845B]">
                  {notice}
                </p>
              )}
            </section>

            {!activeParticipantId && group.status === "OPEN" && (
              <form
                onSubmit={handleJoin}
                className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs"
              >
                <h2 className="text-base font-bold text-[#202020]">
                  Join Group with Your Dietary Rules
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="Your name"
                    className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-sm"
                  />
                  <select
                    value={joinDiet}
                    onChange={(e) => setJoinDiet(e.target.value as DietType)}
                    className="min-h-[42px] rounded-xl border border-stone-300 px-3 text-sm"
                  >
                    {DIETS.map((d) => (
                      <option key={d} value={d}>
                        Diet: {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const active = joinAllergens.includes(a);
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() =>
                          setJoinAllergens((prev) =>
                            active ? prev.filter((x) => x !== a) : [...prev, a]
                          )
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${
                          active
                            ? "border-[#D64545] bg-red-50 text-[#D64545]"
                            : "border-stone-200 bg-[#FAF7F2] text-[#747474]"
                        }`}
                      >
                        {a.replace(/_/g, " ")}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white hover:bg-[#dc5b16]"
                >
                  Join Group Order
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="space-y-3 lg:col-span-7">
                <h2 className="text-base font-bold text-[#202020]">
                  Restaurant Menu
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {menuDishes.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#202020]">
                          {d.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#747474]">
                          {d.veg_type} · ₹{d.price}
                          {d.allergens.length > 0
                            ? ` · Contains ${d.allergens.join(", ")}`
                            : ""}
                        </p>
                      </div>
                      {activeParticipantId && group.status === "OPEN" && (
                        <button
                          type="button"
                          onClick={() => void handleAddDish(d.id)}
                          className="mt-3 min-h-[38px] rounded-lg border border-[#F26B21] px-3 text-xs font-bold text-[#F26B21] hover:bg-orange-50"
                        >
                          Add for me
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <aside className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 lg:col-span-5">
                <h2 className="text-base font-bold text-[#202020]">
                  Group Cart (₹{subtotal})
                </h2>
                {group.items.length === 0 ? (
                  <p className="text-xs text-[#747474]">
                    No items added yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#202020]">
                            {item.dishName} × {item.quantity}
                          </p>
                          <p className="text-[#747474]">
                            Added by {item.participantName} · ₹
                            {item.price * item.quantity}
                          </p>
                        </div>
                        {item.participantId === activeParticipantId &&
                          group.status === "OPEN" && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateQty(item.id, item.quantity - 1)
                                }
                                className="h-7 w-7 rounded border border-stone-300 font-bold"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateQty(item.id, item.quantity + 1)
                                }
                                className="h-7 w-7 rounded border border-stone-300 font-bold"
                              >
                                +
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                )}

                {isHost && group.status === "OPEN" && group.items.length > 0 && (
                  <div className="space-y-3 border-t border-stone-200 pt-3">
                    {!previewData ? (
                      <button
                        type="button"
                        onClick={() => void handlePreview()}
                        className="min-h-[44px] w-full rounded-xl bg-[#F26B21] text-sm font-bold text-white hover:bg-[#dc5b16]"
                      >
                        Preview Group Order
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#202020]">
                          Preview total: ₹{previewData.totalAmount}
                        </p>
                        {previewData.warning && (
                          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                            {previewData.warning}
                          </p>
                        )}
                        {previewData.requiresReconfirm && (
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={reconfirm}
                              onChange={(e) => setReconfirm(e.target.checked)}
                            />
                            Confirm group order above ₹2,000
                          </label>
                        )}
                        <button
                          type="button"
                          disabled={previewData.requiresReconfirm && !reconfirm}
                          onClick={() => void handlePlace()}
                          className="min-h-[44px] w-full rounded-xl bg-[#13845B] text-sm font-bold text-white disabled:opacity-50"
                        >
                          Confirm &amp; Place Group Order
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
