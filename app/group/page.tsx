"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import type { UserProfile } from "@/lib/types";

interface SimpleRest {
  id: string;
  name: string;
  city: string;
  cuisine: string;
}

export default function GroupCreatePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [restaurants, setRestaurants] = useState<SimpleRest[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const sRes = await fetch("/api/session");
      if (sRes.ok) {
        const sJson = (await sRes.json()) as { user?: UserProfile | null };
        if (sJson.user) setUser(sJson.user);
      }
      const rRes = await fetch("/api/restaurants?city=Bengaluru");
      if (rRes.ok) {
        const rJson = (await rRes.json()) as { restaurants?: SimpleRest[] };
        const list = rJson.restaurants ?? [];
        setRestaurants(list);
        if (list[0]) setSelectedId(list[0].id);
      }
    })();
  }, []);

  const handleCreate = async () => {
    setError(null);
    if (!user) {
      router.push("/account?next=/group");
      return;
    }
    const res = await fetch("/api/group-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", restaurantId: selectedId }),
    });
    const json = (await res.json()) as { shareToken?: string; error?: string };
    if (!res.ok || !json.shareToken) {
      setError(json.error ?? "Could not create group order.");
      return;
    }
    setShareUrl(`${window.location.origin}/group/${json.shareToken}`);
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
      <main className="mx-auto max-w-xl space-y-6 px-4 py-8">
        <Link
          href="/"
          className="inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs">
          <h1 className="text-xl font-extrabold text-[#202020]">
            Start a Group Order
          </h1>
          <p className="text-xs text-[#747474]">
            Pick an open restaurant and share the link with friends. Each
            participant sets their own diet and allergen rules; only you (the
            host) can place the final order.
          </p>
          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-[#D64545]">
              {error}
            </p>
          )}
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.cuisine})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleCreate()}
            className="min-h-[44px] w-full rounded-xl bg-[#F26B21] text-sm font-bold text-white hover:bg-[#dc5b16]"
          >
            Create Group Share Link
          </button>
          {shareUrl && (
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
              <p className="font-bold text-[#13845B]">Share link ready:</p>
              <p className="break-all font-mono text-[#202020]">{shareUrl}</p>
              <Link
                href={shareUrl.replace(window.location.origin, "")}
                className="inline-block font-bold text-[#F26B21] underline"
              >
                Open Group Order →
              </Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
