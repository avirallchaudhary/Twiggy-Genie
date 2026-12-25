"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { isSupportedCity, SUPPORTED_CITIES } from "@/lib/cities";
import type { UserProfile } from "@/lib/types";
import { isAddressMatchingCity } from "./address";

interface LocationModalProps {
  user: UserProfile | null;
  currentCity: string;
  onClose: () => void;
  onSelectCity: (city: string, updatedUser?: UserProfile) => void;
}

export function LocationModal({
  user,
  currentCity,
  onClose,
  onSelectCity,
}: LocationModalProps) {
  const [customCity, setCustomCity] = useState("");
  const [address, setAddress] = useState(user?.address ?? "");
  const [saving, setSaving] = useState(false);

  const chooseCity = async (city: string) => {
    if (!user) {
      onSelectCity(city);
      return;
    }

    setSaving(true);
    try {
      const candidate = address.trim() || user.address;
      const nextAddress = isAddressMatchingCity(candidate, city)
        ? candidate
        : "";
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city,
          address: nextAddress,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { user?: UserProfile };
        onSelectCity(city, json.user);
        return;
      }
      onSelectCity(city);
    } finally {
      setSaving(false);
    }
  };

  const unsupportedInput =
    customCity.trim().length > 0 && !isSupportedCity(customCity);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select delivery location"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <h2 className="text-base font-bold text-[#202020]">
            Choose delivery location
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#747474] hover:bg-stone-100"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#747474]">
              Available cities
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SUPPORTED_CITIES.map((city) => {
                const active =
                  currentCity.toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    disabled={saving}
                    onClick={() => void chooseCity(city)}
                    className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[#F26B21] bg-orange-50 text-[#F26B21]"
                        : "border-stone-200 bg-[#FAF7F2] text-[#202020] hover:border-[#F26B21]"
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customCity.trim()) {
                void chooseCity(customCity.trim());
              }
            }}
            className="space-y-2"
          >
            <label className="block text-xs font-semibold text-[#202020]">
              Check another city
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  placeholder="Enter city name"
                  className="min-h-[42px] flex-1 rounded-xl border border-stone-300 px-3 text-sm text-[#202020] focus:border-[#F26B21] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!customCity.trim() || saving}
                  className="min-h-[42px] rounded-xl bg-[#202020] px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Use
                </button>
              </div>
            </label>
            {unsupportedInput && (
              <p className="text-xs text-[#D64545]">
                Restaurant data is currently available only in Bengaluru,
                Mumbai, Delhi, Hyderabad, Pune, and Chennai.
              </p>
            )}
          </form>

          {user ? (
            <label className="block text-xs font-semibold text-[#202020]">
              Delivery address
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, street, area"
                className="mt-1.5 block min-h-[42px] w-full rounded-xl border border-stone-300 px-3 text-sm text-[#202020] focus:border-[#F26B21] focus:outline-none"
              />
            </label>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs">
              <span className="text-[#747474]">
                Sign in to save delivery addresses.
              </span>
              <Link
                href="/account"
                onClick={onClose}
                className="font-bold text-[#F26B21] hover:underline"
              >
                Sign in
              </Link>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
