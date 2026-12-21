"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { DietType, UserProfile } from "@/lib/types";

const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
];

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

interface ProfileModalProps {
  user: UserProfile | null;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDemoLogin: () => Promise<void>;
}

export function ProfileModal({
  user,
  onClose,
  onUserUpdated,
  onDemoLogin,
}: ProfileModalProps) {
  const [name, setName] = useState(user?.name ?? "");
  const [address, setAddress] = useState(user?.address ?? "");
  const [city, setCity] = useState(user?.city ?? "Bengaluru");
  const [diet, setDiet] = useState<DietType>(user?.diet ?? "veg");
  const [allergens, setAllergens] = useState<string[]>(user?.allergens ?? []);
  const [budget, setBudget] = useState(String(user?.budget ?? 500));

  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleAllergen = (item: string) => {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
      onUserUpdated(json.user);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        setError(json.error ?? "Authentication failed.");
        return;
      }
      onUserUpdated(json.user);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-5 shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
          <h2 className="text-base font-bold text-zinc-900">
            {user ? "Food Profile" : "Sign in to Twiggy Genie"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-md text-sm text-zinc-500 hover:bg-zinc-100"
          >
            Close
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        {user ? (
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-medium text-stone-700">
                Name
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900"
                />
              </label>

              <label className="text-xs font-medium text-stone-700">
                Delivery address
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street / area"
                  className="mt-1 block min-h-[42px] w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-medium text-zinc-700">
                City
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-medium text-zinc-700">
                Diet
                <select
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as DietType)}
                  className="mt-1 block min-h-[44px] w-full rounded-md border border-zinc-300 bg-white px-2.5 text-sm text-zinc-900"
                >
                  {DIETS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs font-medium text-zinc-700">
              Budget cap (Rs)
              <input
                type="number"
                min={50}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 block min-h-[44px] w-full rounded-md border border-zinc-300 px-3 text-sm text-zinc-900"
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-zinc-700">
                Allergens
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALLERGENS.map((item) => {
                  const active = allergens.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAllergen(item)}
                      className={`min-h-[36px] rounded-full border px-3 text-xs font-medium transition-colors ${
                        active
                          ? "border-orange-500 bg-orange-50 text-orange-700"
                          : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      {item.replace(/_/g, " ")}
                    </button>
                  );
                })}
              </div>
            </div>

            <motion.button
              type="submit"
              disabled={saving}
              whileTap={{ scale: 0.97 }}
              className="min-h-[44px] w-full rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save profile"}
            </motion.button>
          </form>
        ) : (
          <div className="mt-4 space-y-4">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={async () => {
                await onDemoLogin();
                onClose();
              }}
              className="min-h-[44px] w-full rounded-md bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600"
            >
              Continue as Guest Demo (Bengaluru · veg · Rs 500)
            </motion.button>

            <div className="flex border-b border-zinc-200 text-xs font-medium">
              <button
                type="button"
                onClick={() => setAuthMode("login")}
                className={`min-h-[40px] flex-1 border-b-2 ${
                  authMode === "login"
                    ? "border-orange-500 text-orange-600"
                    : "border-transparent text-zinc-500"
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => setAuthMode("signup")}
                className={`min-h-[40px] flex-1 border-b-2 ${
                  authMode === "signup"
                    ? "border-orange-500 text-orange-600"
                    : "border-transparent text-zinc-500"
                }`}
              >
                Sign up
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-zinc-300 px-3 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-zinc-300 px-3 text-sm"
              />
              <motion.button
                type="submit"
                disabled={saving}
                whileTap={{ scale: 0.97 }}
                className="min-h-[44px] w-full rounded-md bg-[#131921] px-4 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {saving
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Log in"
                    : "Create account"}
              </motion.button>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
