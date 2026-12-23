"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandLogo } from "@/components/BrandLogo";
import { ResendVerificationForm } from "@/components/ResendVerificationForm";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "ok" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState(
    token ? "Verifying your email..." : "Missing verification token."
  );

  useEffect(() => {
    if (!token) return;
    fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          setStatus("error");
          setMessage(json.error ?? "Verification failed.");
          return;
        }
        setStatus("ok");
        setMessage("Email verified. You are now signed in.");
      })
      .catch(() => {
        setStatus("error");
        setMessage("Could not verify email.");
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#202020]">
      <header className="border-b border-stone-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <BrandLogo />
        </div>
      </header>
      <main className="mx-auto max-w-md px-4 py-16">
        <Link
          href="/"
          className="mb-3 inline-block text-xs font-semibold text-[#747474] hover:text-[#F26B21]"
        >
          ‹ Back to Home
        </Link>
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-[#202020]">
            {status === "loading"
              ? "Verifying..."
              : status === "ok"
                ? "Email Verified"
                : "Verification Failed"}
          </h1>
          <p
            className={`mt-2 text-sm ${
              status === "error" ? "text-[#D64545]" : "text-[#747474]"
            }`}
          >
            {message}
          </p>
          {status === "error" && <ResendVerificationForm />}
          <Link
            href="/account"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#F26B21] px-5 text-sm font-bold text-white"
          >
            Go to Account
          </Link>
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] p-8 text-sm text-[#747474]">
          Verifying email...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
