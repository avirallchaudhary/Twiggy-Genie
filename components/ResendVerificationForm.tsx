"use client";

import { useEffect, useState } from "react";

interface ResendVerificationFormProps {
  defaultEmail?: string;
}

export function ResendVerificationForm({
  defaultEmail = "",
}: ResendVerificationFormProps) {
  const [customEmail, setCustomEmail] = useState<string | null>(null);
  const email = customEmail ?? defaultEmail;
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || cooldown > 0) return;
    setError(null);
    setMessage(null);
    setSending(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (res.status === 429) {
        const retry = Number(res.headers.get("Retry-After")) || 60;
        setCooldown(retry);
        setError(json.error ?? `Please wait ${retry} seconds before retrying.`);
        return;
      }
      if (!res.ok) {
        setError(json.error ?? "Could not send verification email.");
        return;
      }
      setMessage(
        json.message ??
          "If an unverified account exists for that email, a new verification link has been sent."
      );
      setCooldown(60);
    } catch {
      setError("Could not send verification email.");
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-2.5 rounded-xl border border-stone-200 bg-[#FAF7F2] p-3.5 text-left"
    >
      <p className="text-xs font-bold text-[#202020]">
        Resend verification link
      </p>
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setCustomEmail(e.target.value)}
        placeholder="you@example.com"
        aria-label="Email for verification link"
        className="block min-h-[42px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-[#202020]"
      />
      <button
        type="submit"
        disabled={sending || cooldown > 0}
        className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-white text-xs font-bold text-[#202020] hover:border-[#F26B21] hover:text-[#F26B21] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {sending
          ? "Sending..."
          : cooldown > 0
            ? `Resend available in ${cooldown}s`
            : "Resend verification link"}
      </button>
      {message && (
        <p className="text-xs font-medium text-[#13845B]">{message}</p>
      )}
      {error && <p className="text-xs font-medium text-[#D64545]">{error}</p>}
    </form>
  );
}
