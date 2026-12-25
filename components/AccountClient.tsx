"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SUPPORTED_CITIES } from "@/lib/cities";
import type { DietType, Order, UserProfile } from "@/lib/types";
import { getSafeRedirectPath } from "@/lib/url";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";
import {
  getFavouritesServerSnapshot,
  loadFavouriteRestaurantIds,
  subscribeFavourites,
  toggleFavouriteRestaurantId,
} from "./dish-variants";
import { ResendVerificationForm } from "./ResendVerificationForm";
import { Badge } from "./ui/Badge";

function SavedRestaurantsBlock() {
  const favIds = useSyncExternalStore(
    subscribeFavourites,
    loadFavouriteRestaurantIds,
    getFavouritesServerSnapshot
  );

  return (
    <div className="rounded-2xl border border-[#E7DFD4] bg-[#FBF8F3] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#6B5E57]">
          Saved restaurants ({favIds.length})
        </p>
        <Link
          href="/search"
          className="text-xs font-semibold text-[#EA580C] hover:underline"
        >
          Discover more ›
        </Link>
      </div>
      {favIds.length === 0 ? (
        <p className="mt-1.5 text-xs text-[#6B5E57]">
          Tap the heart on any restaurant card to save it here.
        </p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {favIds.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7DFD4] bg-[#FFFDF9] px-3 py-1 text-xs font-semibold text-[#2C1810]"
            >
              <Link
                href={`/restaurants/${encodeURIComponent(id)}`}
                className="hover:text-[#EA580C]"
              >
                {id}
              </Link>
              <button
                type="button"
                aria-label={`Remove saved restaurant ${id}`}
                onClick={() => toggleFavouriteRestaurantId(id)}
                className="text-[#6B5E57] hover:text-[#D64545]"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const DIETS: DietType[] = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
];

type AccountTab = "overview" | "preferences" | "orders" | "settings";

export function AccountClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = getSafeRedirectPath(rawNext, "/account");

  const [user, setUser] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [tab, setTab] = useState<AccountTab>("overview");

  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signupName, setSignupName] = useState("");

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const applyUser = (u: UserProfile) => {
    setUser(u);
    setName(u.name);
    setAddress(u.address);
    setCity(u.city);
    setDiet(u.diet);
    setAllergens(u.allergens);
    setBudget(String(u.budget));
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/session");
        if (res.ok) {
          const json = (await res.json()) as {
            user?: UserProfile | null;
            demoEnabled?: boolean;
          };
          if (typeof json.demoEnabled === "boolean") {
            setDemoEnabled(json.demoEnabled);
          }
          if (json.user) {
            applyUser(json.user);
            const oRes = await fetch("/api/orders");
            if (oRes.ok) {
              const oJson = (await oRes.json()) as { orders?: Order[] };
              setOrders(oJson.orders ?? []);
            }
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        authMode === "login"
          ? { email, password }
          : { email, password, name: signupName.trim(), city };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        user?: UserProfile;
        requiresVerification?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Authentication failed.");
        return;
      }
      if (json.requiresVerification) {
        setNotice(
          json.message ??
            "Account created. Verify your email before signing in."
        );
        setAuthMode("login");
        return;
      }
      if (!json.user) {
        setError("Authentication failed.");
        return;
      }
      applyUser(json.user);
      if (rawNext) router.push(nextPath);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          city,
          diet,
          allergens,
          budget: Math.max(50, Number(budget) || 500),
        }),
      });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        setError(json.error ?? "Could not save profile.");
        return;
      }
      applyUser(json.user);
      setNotice("Profile updated.");
    } finally {
      setSaving(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        if (res.status === 403) {
          setDemoEnabled(false);
        }
        setError(json.error ?? "Judge demo access is unavailable.");
        return;
      }
      applyUser(json.user);
      if (nextPath !== "/account") {
        router.push(nextPath);
      }
    } catch {
      setError("Network error while starting demo session.");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setError("Could not sign out. Please try again.");
        return;
      }
      setUser(null);
      setOrders([]);
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing out.");
    }
  };

  const completionFields = [name, address, city, diet].filter(
    (v) => v && v.trim().length > 0
  ).length;
  const completionPct = Math.round((completionFields / 4) * 100);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#202020]">
      <AppHeader
        user={user}
        city={city}
        cartCount={0}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) applyUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Link
          href="/"
          className="mb-3 inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        {loading ? (
          <div className="space-y-3">
            <h1 className="sr-only">Account</h1>
            <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white" />
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <h1 className="text-xl font-extrabold text-[#202020]">
              {authMode === "login" ? "Sign in to Twiggy Genie" : "Create your account"}
            </h1>
            <p className="mt-1 text-xs text-[#747474]">
              Save your delivery address, diet rules, allergens, and order
              history.
            </p>

            <div className="mt-4 flex border-b border-stone-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setError(null);
                }}
                className={`min-h-[40px] flex-1 border-b-2 ${
                  authMode === "login"
                    ? "border-[#F26B21] text-[#F26B21]"
                    : "border-transparent text-[#747474]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setError(null);
                }}
                className={`min-h-[40px] flex-1 border-b-2 ${
                  authMode === "signup"
                    ? "border-[#F26B21] text-[#F26B21]"
                    : "border-transparent text-[#747474]"
                }`}
              >
                Create account
              </button>
            </div>

            {error && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-[#D64545]">
                {error}
              </p>
            )}

            <form onSubmit={handleAuth} className="mt-4 space-y-3">
              {authMode === "signup" && (
                <label className="block text-xs font-semibold">
                  Full name
                  <input
                    type="text"
                    required
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              )}

              <label className="block text-xs font-semibold">
                Email address
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </label>

              <label className="block text-xs font-semibold">
                Password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] w-full rounded-xl bg-[#F26B21] text-sm font-bold text-white hover:bg-[#dc5b16] disabled:opacity-50"
              >
                {saving
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Sign in"
                    : "Create account"}
              </button>
            </form>
            {authMode === "login" && (
              <ResendVerificationForm defaultEmail={email} />
            )}
            <div className="mt-4 border-t border-stone-200 pt-4">
              {demoEnabled ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDemoLogin()}
                    disabled={saving}
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-[#FAF7F2] text-sm font-semibold text-[#202020] hover:border-[#F26B21] disabled:opacity-50"
                  >
                    {saving ? "Please wait..." : "Try Judge Demo"}
                  </button>
                  <p className="mt-2 text-center text-[11px] text-[#747474]">
                    Starts an isolated judge session with its own cart and orders.
                  </p>
                </>
              ) : (
                <p className="rounded-xl bg-[#FAF7F2] px-3 py-2.5 text-center text-xs text-[#6B5E57]">
                  Judge demo access is currently turned off in this environment. Sign in or create an account to continue.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <aside className="space-y-1 rounded-2xl border border-stone-200 bg-white p-3 md:col-span-4 lg:col-span-3">
              {(
                [
                  ["overview", "Overview"],
                  ["preferences", "Diet, Allergens & Budget"],
                  ["orders", "My Orders"],
                  ["settings", "Personal Info & Address"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-semibold ${
                    tab === id
                      ? "bg-orange-50 text-[#F26B21]"
                      : "text-[#202020] hover:bg-[#FAF7F2]"
                  }`}
                >
                  {label}
                </button>
              ))}

              <div className="border-t border-stone-200 pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-semibold text-[#D64545] hover:bg-red-50"
                >
                  Sign out
                </button>
              </div>
            </aside>

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs md:col-span-8 lg:col-span-9">
              {error && (
                <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-[#D64545]">
                  {error}
                </p>
              )}
              {notice && (
                <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-[#13845B]">
                  {notice}
                </p>
              )}

              {tab === "overview" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-xl font-extrabold text-[#202020]">
                        Welcome, {user.name || user.email}
                      </h1>
                      <p className="mt-0.5 text-xs text-[#747474]">
                        {user.email} · Profile {completionPct}% complete
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {user.email.endsWith("@demo.local") && (
                        <Badge tone="neutral">Judge Demo</Badge>
                      )}
                      <Badge tone="orange">{user.diet} diet</Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-[#FAF7F2] p-4">
                      <p className="text-xs font-bold text-[#747474]">
                        Saved delivery location
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#202020]">
                        {user.address || "No street address saved"} · {user.city}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FAF7F2] p-4">
                      <p className="text-xs font-bold text-[#747474]">
                        Default budget &amp; allergens
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#202020]">
                        ₹{user.budget} ·{" "}
                        {user.allergens.length > 0
                          ? user.allergens
                              .map((a) => a.replace(/_/g, " "))
                              .join(", ")
                          : "No allergens"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <Link
                      href="/search"
                      className="inline-flex min-h-[42px] items-center rounded-full bg-[#EA580C] px-4 text-xs font-bold text-white"
                    >
                      Browse food
                    </Link>
                    <Link
                      href="/genie"
                      className="inline-flex min-h-[42px] items-center rounded-full bg-[#7C3AED] px-4 text-xs font-bold text-white"
                    >
                      Open Genie AI
                    </Link>
                    <Link
                      href="/orders"
                      className="inline-flex min-h-[42px] items-center rounded-full border border-[#E7DFD4] px-4 text-xs font-semibold text-[#2C1810]"
                    >
                      View all orders ({orders.length})
                    </Link>
                  </div>

                  <SavedRestaurantsBlock />
                </div>
              )}

              {(tab === "preferences" || tab === "settings") && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <h2 className="text-base font-bold text-[#202020]">
                    {tab === "preferences"
                      ? "Dietary, Allergen & Budget Rules"
                      : "Personal Information & Delivery Address"}
                  </h2>

                  {tab === "settings" ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="text-xs font-semibold">
                        Name
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        City
                        <select
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                        >
                          {SUPPORTED_CITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-semibold sm:col-span-2">
                        Delivery address
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="House, street, landmark"
                          className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                        />
                      </label>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="text-xs font-semibold">
                          Dietary preference
                          <select
                            value={diet}
                            onChange={(e) => setDiet(e.target.value as DietType)}
                            className="mt-1 block min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                          >
                            {DIETS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs font-semibold">
                          Default budget cap (₹{budget})
                          <input
                            type="range"
                            min={100}
                            max={5000}
                            step={50}
                            value={Math.min(5000, Math.max(100, Number(budget) || 500))}
                            onChange={(e) => setBudget(e.target.value)}
                            aria-label="Default budget slider"
                            className="mt-2 block h-2 w-full accent-[#EA580C]"
                          />
                          <input
                            type="number"
                            min={50}
                            value={budget}
                            onChange={(e) => setBudget(e.target.value)}
                            className="mt-2 block min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                          />
                        </label>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold">
                          Allergens to block
                        </span>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {ALLERGENS.map((item) => {
                            const active = allergens.includes(item);
                            return (
                              <button
                                key={item}
                                type="button"
                                onClick={() =>
                                  setAllergens((prev) =>
                                    prev.includes(item)
                                      ? prev.filter((a) => a !== item)
                                      : [...prev, item]
                                  )
                                }
                                className={`min-h-[38px] rounded-full border px-3 text-xs font-medium ${
                                  active
                                    ? "border-[#D64545] bg-red-50 text-[#D64545]"
                                    : "border-stone-300 bg-white text-[#202020]"
                                }`}
                              >
                                {item.replace(/_/g, " ")}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] rounded-xl bg-[#F26B21] px-6 text-sm font-bold text-white hover:bg-[#dc5b16] disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                </form>
              )}

              {tab === "orders" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h1 className="text-xl font-extrabold text-[#2C1810]">
                      My Orders
                    </h1>
                    <Link
                      href="/orders"
                      className="text-xs font-bold text-[#F26B21] hover:underline"
                    >
                      Open full orders page ›
                    </Link>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-sm text-[#747474]">
                      You have not placed any orders yet.
                    </p>
                  ) : (
                    orders.map((o) => (
                      <Link
                        key={o.id}
                        href={`/orders/${o.id}`}
                        className="flex items-center justify-between rounded-xl border border-stone-200 bg-[#FAF7F2] p-3.5 hover:border-[#F26B21]"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#202020]">
                            {o.restaurantName}
                          </p>
                          <p className="text-xs text-[#747474]">
                            {o.items.length} item(s) · ₹{o.totalAmount}
                          </p>
                        </div>
                        <Badge
                          tone={
                            o.status === "DELIVERED"
                              ? "green"
                              : o.status === "CANCELLED"
                                ? "red"
                                : "orange"
                          }
                        >
                          {o.status}
                        </Badge>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}
